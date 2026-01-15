import type { Express } from "express";
import type { Server as HttpServer } from "http";
import { Server as SocketServer } from "socket.io";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";
import { isAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import crypto from "crypto";

// Vault contract address on Polygon (V3 - signed voucher withdrawals)
const VAULT_ADDRESS = "0x1333BEE6504C838ee9ca643a60Ff9fba0b31F64e";
const VERSE_TOKEN = "0xc708D6F2153933DAA50B2D0758955Be0A93A8FEc";
const POLYGON_RPC = "https://polygon-rpc.com";

// Withdrawal settings
const WITHDRAWAL_FEE_VERSE = "5000000000000000000"; // 5 VERSE fee (covers gas)
const MIN_WITHDRAWAL_VERSE = "10000000000000000000"; // 10 VERSE minimum

// Vault V2 ABI
const VAULT_ABI = [
  "function withdraw(uint256 amount) external",
  "function deposit(uint256 amount) external",
  "function getBalance(address user) external view returns (uint256)",
  "function getVaultBalance() external view returns (uint256)",
  "function balances(address) external view returns (uint256)"
];

// Active bets tracking for crash game (includes user's client seed for provably fair)
const activeBets = new Map<string, { amount: string; targetMultiplier: number; clientSeed?: string }>();

// User client seeds storage (per wallet)
const userClientSeeds = new Map<string, string>();

// Provably fair crash system
interface CrashSeed {
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
}

// Current server seed (rotated each game)
let currentSeed: CrashSeed = {
  serverSeed: crypto.randomBytes(32).toString('hex'),
  serverSeedHash: '',
  clientSeed: 'VerseBet_' + Date.now().toString(36),
  nonce: 0
};
currentSeed.serverSeedHash = crypto.createHash('sha256').update(currentSeed.serverSeed).digest('hex');

// ========== VOLATILITY & DISTRIBUTION PARAMETERS ==========
// Operators can tune these for risk management
// All parameters affect provably fair distribution - verification must match!
const CRASH_CONFIG = {
  // Distribution targets (balanced for fair gameplay - must sum to 1.0)
  INSTANT_CRASH_RATE: 0.01,    // 1% instant crash at 1.00x (house edge)
  LOW_CRASH_RATE: 0.14,        // 14% crash between 1.01x-1.5x  (total low: 15%)
  MEDIUM_CRASH_RATE: 0.45,     // 45% crash between 1.5x-3x
  HIGH_CRASH_RATE: 0.30,       // 30% crash between 3x-10x
  JACKPOT_RATE: 0.10,          // 10% crash above 10x
  
  // Jackpot limits
  MAX_MULTIPLIER: 1000,        // Cap for practical purposes
  
  // Animation speed (higher = slower rocket)
  ANIMATION_BASE_INTERVAL: 100, // Base ms per tick (default 80, now 100 for slower)
  GROWTH_RATE_BASE: 0.004,     // Slower base growth rate
  GROWTH_RATE_SCALE: 0.002,    // Slower acceleration
};

let gameState = {
  multiplier: 1.0,
  status: "waiting", // waiting, playing, crashed
  countdown: 5,
  history: [] as any[],
  nextServerSeedHash: currentSeed.serverSeedHash, // Show hash before reveal
  clientSeed: currentSeed.clientSeed,
  nonce: currentSeed.nonce
};

export async function registerRoutes(
  httpServer: HttpServer,
  app: Express
): Promise<HttpServer> {
  const io = new SocketServer(httpServer, {
    cors: { origin: "*" },
  });

  // Config endpoint for frontend (serves non-sensitive config)
  app.get("/api/config", (req, res) => {
    res.json({
      chainId: 137,
      chainName: "Polygon"
    });
  });

  // Status endpoint for testing
  app.get("/api/status", (req, res) => {
    res.json({
      status: "ok",
      serverTime: new Date().toISOString(),
      version: "1.0.0",
      env: process.env.NODE_ENV || "development"
    });
  });

  // Load history from DB
  const history = await storage.getCrashHistory();
  gameState.history = history.map(h => ({ 
    multiplier: h.multiplier, 
    timestamp: h.timestamp,
    serverSeedHash: h.serverSeedHash,
    gameHash: h.gameHash
  }));

  // Provably Fair Crash Point Generator with Balanced Distribution
  // Uses SHA-256 hashing with server seed + client seed + nonce
  // Distribution: 15% low (<1.5x), 45% medium (1.5-3x), 30% high (3-10x), 10% jackpot (>10x)
  function generateProvablyFairCrashPoint(): { 
    crashPoint: number; 
    gameHash: string;
    serverSeed: string;
    serverSeedHash: string;
    clientSeed: string;
    nonce: number;
  } {
    const { serverSeed, clientSeed, nonce } = currentSeed;
    const serverSeedHash = currentSeed.serverSeedHash;
    
    // Create deterministic game hash from combined seeds (SHA-256)
    const combinedSeed = `${serverSeed}:${clientSeed}:${nonce}`;
    const gameHash = crypto.createHash('sha256').update(combinedSeed).digest('hex');
    
    // Convert first 8 bytes of hash to float between 0-1
    const hashBuffer = Buffer.from(gameHash, 'hex');
    let randomFloat = 0;
    for (let i = 0; i < 8; i++) {
      randomFloat += hashBuffer[i] / Math.pow(256, i + 1);
    }
    
    let crashPoint: number;
    const cfg = CRASH_CONFIG;
    
    // Balanced distribution using cumulative probability ranges
    // This is fully provably fair - only depends on hash from seeds
    // [0, 0.01) = instant crash at 1.00x
    // [0.01, 0.15) = low crash (1.01x - 1.5x)
    // [0.15, 0.60) = medium crash (1.5x - 3x)
    // [0.60, 0.90) = high crash (3x - 10x)
    // [0.90, 1.00) = jackpot (10x+)
    
    const instant = cfg.INSTANT_CRASH_RATE;
    const low = instant + cfg.LOW_CRASH_RATE;
    const medium = low + cfg.MEDIUM_CRASH_RATE;
    const high = medium + cfg.HIGH_CRASH_RATE;
    
    if (randomFloat < instant) {
      // 1% instant crash at 1.00x (house edge)
      crashPoint = 1.00;
    } else if (randomFloat < low) {
      // Low crash range: 1.01x - 1.5x
      const rangePos = (randomFloat - instant) / cfg.LOW_CRASH_RATE;
      crashPoint = 1.01 + (rangePos * 0.49);
    } else if (randomFloat < medium) {
      // Medium crash range: 1.5x - 3x
      const rangePos = (randomFloat - low) / cfg.MEDIUM_CRASH_RATE;
      crashPoint = 1.5 + (rangePos * 1.5);
    } else if (randomFloat < high) {
      // High crash range: 3x - 10x
      const rangePos = (randomFloat - medium) / cfg.HIGH_CRASH_RATE;
      crashPoint = 3 + (rangePos * 7);
    } else {
      // Jackpot range: 10x - 1000x (exponential for excitement)
      const rangePos = (randomFloat - high) / cfg.JACKPOT_RATE;
      crashPoint = 10 * Math.pow(100, rangePos);
    }
    
    // Cap at max multiplier and ensure minimum
    crashPoint = Math.min(cfg.MAX_MULTIPLIER, crashPoint);
    crashPoint = Math.max(1.00, crashPoint);
    
    // Prepare next seed for next game
    const nextServerSeed = crypto.randomBytes(32).toString('hex');
    const nextServerSeedHash = crypto.createHash('sha256').update(nextServerSeed).digest('hex');
    
    // Store for next game
    currentSeed = {
      serverSeed: nextServerSeed,
      serverSeedHash: nextServerSeedHash,
      clientSeed: clientSeed,
      nonce: nonce + 1
    };
    
    console.log(`[CRASH] Game #${nonce} | Target: ${crashPoint.toFixed(2)}x | Hash: ${gameHash.substring(0, 16)}...`);
    
    return {
      crashPoint,
      gameHash,
      serverSeed,
      serverSeedHash,
      clientSeed,
      nonce
    };
  }
  
  function startCrashLoop() {
    gameState.status = "waiting";
    gameState.countdown = 5;
    gameState.multiplier = 1.0;
    gameState.nextServerSeedHash = currentSeed.serverSeedHash;
    gameState.clientSeed = currentSeed.clientSeed;
    gameState.nonce = currentSeed.nonce;

    const waitInterval = setInterval(() => {
      gameState.countdown--;
      io.emit("crash_state", gameState);
      if (gameState.countdown <= 0) {
        clearInterval(waitInterval);
        gameState.status = "playing";
        
        // Snapshot current round's bets (keep activeBets populated for cashout)
        const currentRoundBets = new Map(activeBets);
        
        // Capture current round's participants and their seeds for provably fair
        // Each participant's seed influences the outcome, stored for verification
        const roundParticipants: { address: string; clientSeed: string }[] = [];
        Array.from(currentRoundBets.entries()).forEach(([addr, bet]) => {
          if (bet.clientSeed) {
            roundParticipants.push({ address: addr, clientSeed: bet.clientSeed });
          }
        });
        
        // Create deterministic base seed using server seed hash (already public)
        // This ensures the aggregation is fully reproducible by users
        const baseSeed = currentSeed.serverSeedHash.substring(0, 16);
        const participantSeeds = roundParticipants.map(p => `${p.address}:${p.clientSeed}`).sort();
        const aggregatedInput = participantSeeds.join('|') + '|' + baseSeed;
        const aggregatedClientSeed = crypto.createHash('sha256').update(aggregatedInput).digest('hex').substring(0, 32);
        currentSeed.clientSeed = aggregatedClientSeed;
        
        if (roundParticipants.length > 0) {
          console.log(`[CRASH] Aggregated ${roundParticipants.length} user seeds: ${participantSeeds.slice(0, 2).join(', ')}...`);
        }
        
        // Generate provably fair crash point (now includes user seeds)
        const crashData = generateProvablyFairCrashPoint();
        const target = crashData.crashPoint;
        
        // Dynamic speed: starts slow, accelerates as multiplier grows
        // Using config for operator-tunable animation speed
        const baseInterval = CRASH_CONFIG.ANIMATION_BASE_INTERVAL;
        
        const gameInterval = setInterval(async () => {
          // Dynamic growth rate - slower progression for better UX
          // Using config values for tunable speed
          const growthRate = CRASH_CONFIG.GROWTH_RATE_BASE + (gameState.multiplier * CRASH_CONFIG.GROWTH_RATE_SCALE);
          gameState.multiplier += growthRate;
          
          // SERVER-SIDE AUTO-CASHOUT: Check all active bets for target multiplier
          // This prevents latency-induced losses by processing cashouts on server
          for (const [addr, bet] of Array.from(activeBets.entries())) {
            if (bet.targetMultiplier) {
              const targetMult = bet.targetMultiplier / 100; // Convert from int (200 = 2.00x)
              if (gameState.multiplier >= targetMult) {
                // Auto-cashout triggered server-side
                // Use the exact target multiplier to be fair and consistent with UI
                const multiplier = bet.targetMultiplier;
                const winAmount = (BigInt(bet.amount) * BigInt(multiplier) / BigInt(100)).toString();
                
                try {
                  // Atomic check-and-remove to prevent multiple auto-cashouts
                  if (activeBets.has(addr)) {
                    activeBets.delete(addr);
                    
                    await storage.creditBalance(addr, winAmount, "win", undefined, "crash");
                    
                    // Notify client of auto-cashout
                    io.emit("crash_cashout", {
                      address: addr,
                      multiplier: (multiplier / 100).toFixed(2),
                      payout: winAmount,
                      autoCashout: true
                    });
                    
                    console.log(`[CRASH] Auto-cashout for ${addr} at ${(multiplier / 100).toFixed(2)}x (target: ${targetMult}x)`);
                  }
                } catch (e) {
                  console.error(`[CRASH] Auto-cashout failed for ${addr}:`, e);
                }
              }
            }
          }
          
          io.emit("crash_state", gameState);
          
          if (gameState.multiplier >= target) {
            clearInterval(gameInterval);
            gameState.status = "crashed";
            const crashVal = target.toFixed(2);
            
            // Save full provably fair data including participant seeds
            const participantSeedsJson = JSON.stringify(roundParticipants);
            const newResult = { 
              multiplier: crashVal, 
              timestamp: new Date().toISOString(),
              serverSeed: crashData.serverSeed,
              serverSeedHash: crashData.serverSeedHash,
              clientSeed: crashData.clientSeed,
              nonce: crashData.nonce.toString(),
              gameHash: crashData.gameHash,
              participantSeeds: participantSeedsJson  // For verification
            };
            
            gameState.history.unshift({
              multiplier: crashVal,
              timestamp: newResult.timestamp,
              serverSeedHash: crashData.serverSeedHash,
              gameHash: crashData.gameHash,
              participantCount: roundParticipants.length
            });
            if (gameState.history.length > 10) gameState.history.pop();
            
            // Clear active bets after round ends - ensures clean state for next round
            activeBets.clear();
            
            // Save to DB with all provably fair data
            try {
              await storage.addCrashResult(newResult);
              console.log(`[CRASH] Saved game #${crashData.nonce} at ${crashVal}x with ${roundParticipants.length} participant seeds`);
            } catch (e) {
              console.error("Failed to save crash result:", e);
            }
            
            io.emit("crash_state", gameState);
            setTimeout(startCrashLoop, 3000);
          }
        }, baseInterval);
      }
    }, 1000);
  }

  startCrashLoop();

  io.on("connection", (socket) => {
    socket.emit("crash_state", gameState);
  });

  // Get transaction history
  app.get("/api/transactions/:walletAddress", async (req, res) => {
    try {
      const { walletAddress } = req.params;
      if (!isAddress(walletAddress)) {
        return res.status(400).json({ error: "Invalid address" });
      }
      const transactions = await storage.getTransactions(walletAddress);
      res.json(transactions);
    } catch (err) {
      res.status(500).json({ error: "Failed to fetch transactions" });
    }
  });

  // Get betting history (combined from all games)
  app.get("/api/betting-history/:walletAddress", async (req, res) => {
    try {
      const { walletAddress } = req.params;
      if (!isAddress(walletAddress)) {
        return res.status(400).json({ error: "Invalid address" });
      }

      const dice = await storage.getRecentDiceBets(walletAddress, 20);
      const price = await storage.getPriceBetsForUser(walletAddress, 20);
      const txs = await storage.getTransactions(walletAddress);

      const history: any[] = [];

      dice.forEach(b => {
        history.push({
          gameType: 'dice',
          amount: parseFloat(b.stake) / 1e18,
          isWin: b.result === 'win',
          payout: b.payout ? parseFloat(b.payout) / 1e18 : 0,
          details: `Roll ${b.diceResult} vs ${b.target}`,
          timestamp: b.createdAt
        });
      });

      price.forEach(b => {
        history.push({
          gameType: 'price',
          amount: parseFloat(b.stake) / 1e18,
          isWin: b.result === 'win',
          payout: b.payout ? parseFloat(b.payout) / 1e18 : 0,
          details: `${b.direction.toUpperCase()} bet`,
          timestamp: b.placedAt
        });
      });

      // Special handling for Lucky Pot to show correct bet amount and win amount separately
      const potBets = txs.filter(t => t.game === 'pot' && t.type === 'bet');
      const potWins = txs.filter(t => t.game === 'pot' && t.type === 'win');
      const crashTxs = txs.filter(t => t.game === 'crash');

      potBets.forEach(t => {
        const amount = Math.abs(parseFloat(t.amount) / 1e18);
        history.push({
          gameType: 'pot',
          amount: amount,
          isWin: false,
          payout: 0,
          details: 'BET',
          timestamp: t.createdAt
        });
      });

      potWins.forEach(t => {
        const amount = Math.abs(parseFloat(t.amount) / 1e18);
        // Try to find the corresponding bet to show the stake if possible, 
        // but since they are separate rows in DB, we'll just show the payout
        history.push({
          gameType: 'pot',
          amount: 0, 
          isWin: true,
          payout: amount,
          details: 'WIN',
          timestamp: t.createdAt
        });
      });

      crashTxs.filter(t => t.type === 'win' || t.type === 'bet').forEach(t => {
        const amount = Math.abs(parseFloat(t.amount) / 1e18);
        history.push({
          gameType: t.game,
          amount: t.type === 'bet' ? amount : 0,
          isWin: t.type === 'win',
          payout: t.type === 'win' ? amount : 0,
          details: t.type === 'win' ? 'WIN' : 'BET',
          timestamp: t.createdAt
        });
      });

      history.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      res.json(history.slice(0, 20));
    } catch (err) {
      console.error("Betting history error:", err);
      res.status(500).json({ error: "Failed to fetch betting history" });
    }
  });

  app.get(api.greetings.list.path, async (_req, res) => {
    const result = await storage.getGreetings();
    res.json(result);
  });

  app.post(api.greetings.create.path, async (req, res) => {
    try {
      const input = api.greetings.create.input.parse(req.body);
      const result = await storage.createGreeting(input);
      res.status(201).json(result);
    } catch (err) {
      if (err instanceof z.ZodError) {
        res.status(400).json({ message: "Invalid input" });
        return;
      }
      throw err;
    }
  });

  // ============ CRASH VERIFICATION API ============
  
  // Get current crash seed info (for users to verify before game)
  app.get("/api/crash/seeds", (_req, res) => {
    res.json({
      nextServerSeedHash: currentSeed.serverSeedHash,
      clientSeed: currentSeed.clientSeed,
      nonce: currentSeed.nonce
    });
  });
  
  // Verify a past crash result
  app.post("/api/crash/verify", async (req, res) => {
    try {
      const schema = z.object({
        serverSeed: z.string(),
        clientSeed: z.string(),
        nonce: z.number()
      });
      const { serverSeed, clientSeed, nonce } = schema.parse(req.body);
      
      // Recreate the hash
      const combinedSeed = `${serverSeed}:${clientSeed}:${nonce}`;
      const gameHash = crypto.createHash('sha256').update(combinedSeed).digest('hex');
      const serverSeedHash = crypto.createHash('sha256').update(serverSeed).digest('hex');
      
      // Convert to float
      const hashBuffer = Buffer.from(gameHash, 'hex');
      let randomFloat = 0;
      for (let i = 0; i < 8; i++) {
        randomFloat += hashBuffer[i] / Math.pow(256, i + 1);
      }
      
      // Calculate crash point using balanced distribution (matches game logic exactly)
      // Distribution: 1% instant, 14% low, 45% medium, 30% high, 10% jackpot
      const cfg = CRASH_CONFIG;
      const instant = cfg.INSTANT_CRASH_RATE;
      const low = instant + cfg.LOW_CRASH_RATE;
      const medium = low + cfg.MEDIUM_CRASH_RATE;
      const high = medium + cfg.HIGH_CRASH_RATE;
      
      let crashPoint: number;
      if (randomFloat < instant) {
        crashPoint = 1.00;
      } else if (randomFloat < low) {
        const rangePos = (randomFloat - instant) / cfg.LOW_CRASH_RATE;
        crashPoint = 1.01 + (rangePos * 0.49);
      } else if (randomFloat < medium) {
        const rangePos = (randomFloat - low) / cfg.MEDIUM_CRASH_RATE;
        crashPoint = 1.5 + (rangePos * 1.5);
      } else if (randomFloat < high) {
        const rangePos = (randomFloat - medium) / cfg.HIGH_CRASH_RATE;
        crashPoint = 3 + (rangePos * 7);
      } else {
        const rangePos = (randomFloat - high) / cfg.JACKPOT_RATE;
        crashPoint = 10 * Math.pow(100, rangePos);
      }
      crashPoint = Math.min(cfg.MAX_MULTIPLIER, crashPoint);
      crashPoint = Math.max(1.00, crashPoint);
      
      res.json({
        verified: true,
        serverSeedHash,
        gameHash,
        crashPoint: crashPoint.toFixed(2),
        randomFloat: randomFloat.toFixed(8)
      });
    } catch (err) {
      console.error("Crash verify error:", err);
      res.status(400).json({ error: "Invalid verification data" });
    }
  });
  
  // Get crash history with provably fair data including participant seeds
  app.get("/api/crash/history", async (_req, res) => {
    try {
      const history = await storage.getCrashHistory();
      res.json(history.map(h => ({
        id: h.id,
        multiplier: h.multiplier,
        timestamp: h.timestamp,
        serverSeed: h.serverSeed,
        serverSeedHash: h.serverSeedHash,
        clientSeed: h.clientSeed,
        nonce: h.nonce,
        gameHash: h.gameHash,
        participantSeeds: h.participantSeeds ? JSON.parse(h.participantSeeds) : [],
        // Include base seed derivation info for verification
        baseSeed: h.serverSeedHash?.substring(0, 16)
      })));
    } catch (err) {
      console.error("Get crash history error:", err);
      res.status(500).json({ error: "Failed to get crash history" });
    }
  });

  // ============ INTERNAL BALANCE API ============

  // Get balance for wallet
  app.get("/api/balance/:walletAddress", async (req, res) => {
    try {
      const { walletAddress } = req.params;
      console.log(`[BALANCE_REQUEST] Received for: ${walletAddress} from origin: ${req.headers.origin}`);
      
      if (!walletAddress || !isAddress(walletAddress)) {
        console.error(`[BALANCE_ERROR] Invalid address: ${walletAddress}`);
        return res.status(400).json({ error: "Invalid wallet address" });
      }
      const balance = await storage.getBalance(walletAddress);
      console.log(`[BALANCE_FETCH] Wallet: ${walletAddress.toLowerCase()} | Balance: ${balance}`);
      
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.json({ balance, walletAddress: walletAddress.toLowerCase(), timestamp: Date.now() });
    } catch (err) {
      console.error("Get balance error:", err);
      res.status(500).json({ error: "Failed to get balance" });
    }
  });

  // Credit balance after deposit (called when user deposits to vault)
  app.post("/api/deposit", async (req, res) => {
    try {
      const schema = z.object({
        walletAddress: z.string(),
        amount: z.string(),
        txHash: z.string(),
      });
      const { walletAddress, amount, txHash } = schema.parse(req.body);
      
      if (!isAddress(walletAddress)) {
        return res.status(400).json({ error: "Invalid wallet address" });
      }
      
      const updated = await storage.creditBalance(walletAddress, amount, "deposit", txHash);
      res.json({ success: true, balance: updated.balance });
    } catch (err) {
      console.error("Deposit error:", err);
      res.status(500).json({ error: "Failed to process deposit" });
    }
  });

  // Place bet using internal balance
  app.post("/api/bet", async (req, res) => {
    try {
      const schema = z.object({
        walletAddress: z.string(),
        amount: z.string(),
        game: z.enum(["crash", "dice", "pot", "price"]),
        params: z.any().optional(),
      });
      const { walletAddress, amount, game, params } = schema.parse(req.body);
      
      if (!isAddress(walletAddress)) {
        return res.status(400).json({ error: "Invalid wallet address" });
      }
      
      // Validate amount
      const amountBigInt = BigInt(amount);
      if (amountBigInt <= BigInt(0)) {
        return res.status(400).json({ error: "Invalid bet amount" });
      }
      
      // Debit balance (server-side validation)
      console.log(`Attempting to debit ${amount} from ${walletAddress} for ${game}`);
      const updated = await storage.debitBalance(walletAddress, amount, "bet", game);
      if (!updated) {
        console.error(`Insufficient balance for ${walletAddress}. Required: ${amount}`);
        return res.status(400).json({ error: "Insufficient balance" });
      }
      
      // Handle game-specific logic
      let result: any = { success: true, balance: updated.balance };
      
      if (game === "crash") {
        // Store active bet for crash game with user's client seed
        const targetMultiplier = params?.targetMultiplier || 200;
        const userClientSeed = params?.clientSeed || undefined;
        activeBets.set(walletAddress.toLowerCase(), { amount, targetMultiplier, clientSeed: userClientSeed });
        
        // Store user's client seed if provided (for use in crash calculations)
        if (userClientSeed) {
          userClientSeeds.set(walletAddress.toLowerCase(), userClientSeed);
        }
        result.message = "Bet placed for crash game";
        result.clientSeedUsed = userClientSeed || currentSeed.clientSeed;
        
        // Broadcast bet to all connected clients
        const amountVerse = Math.floor(Number(BigInt(amount) / BigInt(10**18)));
        io.emit("crash_bet", {
          address: walletAddress,
          amount: amountVerse,
          target: targetMultiplier
        });
      } else if (game === "dice") {
        // Instant dice result
        const rollUnder = params?.rollUnder ?? true;
        const roll = Math.floor(Math.random() * 100) + 1;
        const won = (rollUnder && roll < 50) || (!rollUnder && roll >= 50);
        
        if (won) {
          const winAmount = (BigInt(amount) * BigInt(195) / BigInt(100)).toString();
          await storage.creditBalance(walletAddress, winAmount, "win", undefined, "dice");
          result.won = true;
          result.roll = roll;
          result.payout = winAmount;
          result.balance = (BigInt(updated.balance) + BigInt(winAmount)).toString();
        } else {
          result.won = false;
          result.roll = roll;
        }
      } else if (game === "pot") {
        // Add to pot draw
        result.message = "Entered pot draw";
      } else if (game === "price") {
        // Price bet (simplified - instant result based on random)
        const predictUp = params?.predictUp ?? true;
        const priceUp = Math.random() > 0.5;
        const won = predictUp === priceUp;
        
        if (won) {
          const winAmount = (BigInt(amount) * BigInt(190) / BigInt(100)).toString();
          await storage.creditBalance(walletAddress, winAmount, "win", undefined, "price");
          result.won = true;
          result.payout = winAmount;
          result.balance = (BigInt(updated.balance) + BigInt(winAmount)).toString();
        } else {
          result.won = false;
        }
      }
      
      res.json(result);
    } catch (err) {
      console.error("Bet error:", err);
      res.status(500).json({ error: "Failed to place bet" });
    }
  });

  // Cash out from crash game
  app.post("/api/cashout", async (req, res) => {
    try {
      const schema = z.object({
        walletAddress: z.string(),
      });
      const { walletAddress } = schema.parse(req.body);
      
      const addr = walletAddress.toLowerCase();
      
      if (gameState.status !== "playing") {
        return res.status(400).json({ error: "Game not in progress" });
      }
      
      // Atomic check-and-get-and-remove
      const bet = activeBets.get(addr);
      if (!bet) {
        return res.status(400).json({ error: "No active bet found" });
      }
      
      // Atomic removal to prevent race condition with auto-cashout
      activeBets.delete(addr);
      
      // Calculate winnings based on current multiplier
      const multiplier = Math.floor(gameState.multiplier * 100);
      const winAmount = (BigInt(bet.amount) * BigInt(multiplier) / BigInt(100)).toString();
      
      await storage.creditBalance(addr, winAmount, "win", undefined, "crash");
      
      const balance = await storage.getBalance(walletAddress);
      
      // Broadcast cashout to all connected clients
      io.emit("crash_cashout", {
        address: walletAddress,
        multiplier: gameState.multiplier.toFixed(2),
        payout: winAmount
      });
      
      res.json({ 
        success: true, 
        multiplier: gameState.multiplier.toFixed(2),
        payout: winAmount,
        balance 
      });
    } catch (err) {
      console.error("Cashout error:", err);
      res.status(500).json({ error: "Failed to cash out" });
    }
  });

  // Get withdrawal fee info
  app.get("/api/withdraw/info", async (_req, res) => {
    res.json({
      fee: WITHDRAWAL_FEE_VERSE,
      feeFormatted: "5",
      minAmount: MIN_WITHDRAWAL_VERSE,
      minFormatted: "10"
    });
  });

  // Request withdrawal voucher (signs EIP-712 message for user to submit to contract)
  app.post("/api/withdraw", async (req, res) => {
    try {
      const schema = z.object({
        walletAddress: z.string(),
        amount: z.string(),
      });
      const { walletAddress, amount } = schema.parse(req.body);
      
      if (!isAddress(walletAddress)) {
        return res.status(400).json({ error: "Invalid wallet address" });
      }
      
      // Check minimum withdrawal
      const amountBigInt = BigInt(amount);
      const minBigInt = BigInt(MIN_WITHDRAWAL_VERSE);
      if (amountBigInt < minBigInt) {
        return res.status(400).json({ error: "Minimum withdrawal is 10 VERSE" });
      }
      
      // Check if private key is configured
      const privateKey = process.env.VAULT_PRIVATE_KEY;
      if (!privateKey) {
        return res.status(500).json({ error: "Withdrawal system not configured" });
      }
      
      // Check user's balance (amount only - fee is taken by contract)
      const currentBalance = await storage.getBalance(walletAddress);
      if (BigInt(currentBalance) < amountBigInt) {
        return res.status(400).json({ error: "Insufficient balance" });
      }
      
      // Debit balance now (before signing voucher)
      const updated = await storage.debitBalance(walletAddress, amount, "withdraw");
      if (!updated) {
        return res.status(400).json({ error: "Failed to debit balance" });
      }
      
      try {
        // Generate unique nonce and expiry
        const nonce = Date.now();
        const expiry = Math.floor(Date.now() / 1000) + 3600; // 1 hour expiry
        
        // EIP-712 domain
        const domain = {
          name: "VerseBetVault",
          version: "3",
          chainId: 137, // Polygon
          verifyingContract: VAULT_ADDRESS
        };
        
        // EIP-712 types
        const types = {
          Withdraw: [
            { name: "user", type: "address" },
            { name: "amount", type: "uint256" },
            { name: "nonce", type: "uint256" },
            { name: "expiry", type: "uint256" }
          ]
        };
        
        // Message to sign
        const message = {
          user: walletAddress,
          amount: amount,
          nonce: nonce,
          expiry: expiry
        };
        
        // Sign the message with viem - ensure 0x prefix
        const formattedKey = privateKey.startsWith('0x') ? privateKey : `0x${privateKey}`;
        const account = privateKeyToAccount(formattedKey as `0x${string}`);
        const signature = await account.signTypedData({
          domain: {
            ...domain,
            verifyingContract: VAULT_ADDRESS as `0x${string}`
          },
          types,
          primaryType: 'Withdraw',
          message
        });
        
        console.log(`Withdrawal voucher signed: ${amount} for ${walletAddress}, nonce: ${nonce}`);
        
        res.json({ 
          success: true, 
          voucher: {
            amount: amount,
            nonce: nonce,
            expiry: expiry,
            signature: signature
          },
          balance: updated.balance,
          message: "Voucher ready! Please confirm withdrawal in your wallet."
        });
      } catch (signErr: any) {
        console.error("Voucher signing failed:", signErr);
        
        // Refund the balance if signing fails
        await storage.creditBalance(walletAddress, amount, "refund", undefined, "voucher_failed");
        
        res.status(500).json({ 
          error: "Failed to generate withdrawal voucher", 
          details: signErr.message 
        });
      }
    } catch (err) {
      console.error("Withdraw error:", err);
      res.status(500).json({ error: "Failed to process withdrawal" });
    }
  });

  // Refund failed withdrawal (when on-chain tx fails)
  app.post("/api/withdraw/refund", async (req, res) => {
    try {
      const schema = z.object({
        walletAddress: z.string(),
        amount: z.string(),
        nonce: z.number(),
      });
      const { walletAddress, amount, nonce } = schema.parse(req.body);
      
      if (!isAddress(walletAddress)) {
        return res.status(400).json({ error: "Invalid wallet address" });
      }
      
      // Credit back the amount
      await storage.creditBalance(walletAddress, amount, "refund", undefined, "withdrawal_failed_onchain");
      
      const balance = await storage.getBalance(walletAddress);
      
      console.log(`Withdrawal refunded: ${amount} for ${walletAddress}, nonce: ${nonce}`);
      
      res.json({ 
        success: true, 
        balance: balance,
        message: "Balance refunded due to failed transaction"
      });
    } catch (err) {
      console.error("Refund error:", err);
      res.status(500).json({ error: "Failed to process refund" });
    }
  });

  // Admin: Get pending withdrawals
  app.get("/api/admin/withdrawals", async (req, res) => {
    try {
      const withdrawals = await storage.getPendingWithdrawals();
      res.json({ success: true, withdrawals });
    } catch (err) {
      console.error("Get withdrawals error:", err);
      res.status(500).json({ error: "Failed to get withdrawals" });
    }
  });

  // Admin: Complete a withdrawal (after manually sending tokens)
  app.post("/api/admin/withdrawals/:id/complete", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const { txHash } = req.body;
      
      const updated = await storage.completeWithdrawal(id, txHash);
      if (!updated) {
        return res.status(404).json({ error: "Withdrawal not found or already processed" });
      }
      
      res.json({ success: true, withdrawal: updated });
    } catch (err) {
      console.error("Complete withdrawal error:", err);
      res.status(500).json({ error: "Failed to complete withdrawal" });
    }
  });

  // Admin: Cancel a withdrawal (refund balance)
  app.post("/api/admin/withdrawals/:id/cancel", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      
      const updated = await storage.cancelWithdrawal(id);
      if (!updated) {
        return res.status(404).json({ error: "Withdrawal not found or already processed" });
      }
      
      res.json({ success: true, withdrawal: updated });
    } catch (err) {
      console.error("Cancel withdrawal error:", err);
      res.status(500).json({ error: "Failed to cancel withdrawal" });
    }
  });

  // Handle crash game losses when game crashes
  io.on("connection", (socket) => {
    socket.emit("crash_state", gameState);
    
    socket.on("get_balance", async (walletAddress: string) => {
      if (walletAddress && isAddress(walletAddress)) {
        const balance = await storage.getBalance(walletAddress);
        socket.emit("balance_update", { balance });
      }
    });
  });

  // ============ LUCKY POT GAME SYSTEM ============
  
  const POT_ROUND_DURATION = 60; // 60 seconds per round
  let potState = {
    roundId: 0,
    totalPot: "0",
    countdown: POT_ROUND_DURATION,
    status: "waiting", // waiting, drawing
    participants: [] as { address: string; amount: string; chance: number }[],
    serverSeedHash: "",
    lastWinner: null as { address: string; amount: string; chance: string } | null
  };

  // Initialize or get active pot round
  async function initPotRound() {
    let round = await storage.getActivePotRound();
    if (!round) {
      const serverSeed = crypto.randomBytes(32).toString('hex');
      const serverSeedHash = crypto.createHash('sha256').update(serverSeed).digest('hex');
      round = await storage.createPotRound(serverSeed, serverSeedHash);
    }
    
    potState.roundId = round.id;
    potState.totalPot = round.totalPot;
    potState.serverSeedHash = round.serverSeedHash || "";
    potState.status = "waiting";
    potState.countdown = POT_ROUND_DURATION;
    
    // Load existing entries
    const entries = await storage.getPotEntries(round.id);
    const totalBigInt = BigInt(round.totalPot || "0");
    
    potState.participants = entries.map(e => ({
      address: e.walletAddress,
      amount: e.amount,
      chance: totalBigInt > BigInt(0) ? Number(BigInt(e.amount) * BigInt(10000) / totalBigInt) / 100 : 0
    }));
    
    console.log(`[POT] Round #${round.id} initialized with ${entries.length} entries, pot: ${round.totalPot}`);
  }

  // Pot game loop
  async function runPotLoop() {
    await initPotRound();
    
    const potInterval = setInterval(async () => {
      potState.countdown--;
      
      // Broadcast pot state every second
      io.emit("pot_state", potState);
      
      if (potState.countdown <= 0) {
        // Time to draw winner
        potState.status = "drawing";
        io.emit("pot_state", potState);
        
        if (potState.participants.length > 0 && BigInt(potState.totalPot) > BigInt(0)) {
          // Get round data
          const round = await storage.getActivePotRound();
          if (round && round.serverSeed) {
            // Weighted random selection based on contribution
            const totalBigInt = BigInt(potState.totalPot);
            const entries = await storage.getPotEntries(round.id);
            
            // Create deterministic random using server seed
            const randomHash = crypto.createHash('sha256').update(round.serverSeed + round.id.toString()).digest('hex');
            const randomBigInt = BigInt('0x' + randomHash.substring(0, 16));
            const winningTicket = randomBigInt % totalBigInt;
            
            // Find winner by walking through cumulative amounts
            let cumulative = BigInt(0);
            let winner = entries[0];
            for (const entry of entries) {
              cumulative += BigInt(entry.amount);
              if (winningTicket < cumulative) {
                winner = entry;
                break;
              }
            }
            
            // Calculate winner's chance
            const winnerChance = (Number(BigInt(winner.amount) * BigInt(10000) / totalBigInt) / 100).toFixed(2);
            
            // Credit winner
            await storage.creditBalance(winner.walletAddress, potState.totalPot, "win", undefined, "pot");
            
            // Complete round in DB
            await storage.completePotRound(round.id, winner.walletAddress, potState.totalPot, winnerChance);
            
            potState.lastWinner = {
              address: winner.walletAddress,
              amount: potState.totalPot,
              chance: winnerChance
            };
            
            console.log(`[POT] Winner: ${winner.walletAddress} won ${potState.totalPot} with ${winnerChance}% chance`);
            
            // Broadcast winner
            io.emit("pot_winner", potState.lastWinner);
          }
        }
        
        // Start new round after short delay
        setTimeout(async () => {
          const serverSeed = crypto.randomBytes(32).toString('hex');
          const serverSeedHash = crypto.createHash('sha256').update(serverSeed).digest('hex');
          const newRound = await storage.createPotRound(serverSeed, serverSeedHash);
          
          potState.roundId = newRound.id;
          potState.totalPot = "0";
          potState.participants = [];
          potState.serverSeedHash = serverSeedHash;
          potState.status = "waiting";
          potState.countdown = POT_ROUND_DURATION;
          
          console.log(`[POT] New round #${newRound.id} started`);
          io.emit("pot_state", potState);
        }, 3000);
      }
    }, 1000);
  }

  // Start pot game loop
  runPotLoop();

  // Get current pot state
  app.get("/api/pot/state", async (_req, res) => {
    res.json(potState);
  });

  // Get recent pot winners (last 5 rounds)
  app.get("/api/pot/winners", async (_req, res) => {
    try {
      const winners = await storage.getRecentPotWinners(5);
      res.json(winners.map(w => ({
        address: w.winnerAddress,
        amount: w.winnerAmount,
        chance: w.winnerChance,
        totalPot: w.totalPot,
        endedAt: w.endedAt
      })));
    } catch (err) {
      console.error("Get pot winners error:", err);
      res.status(500).json({ error: "Failed to get winners" });
    }
  });

  // Join pot (place bet)
  app.post("/api/pot/join", async (req, res) => {
    try {
      const schema = z.object({
        walletAddress: z.string(),
        amount: z.string(),
      });
      const { walletAddress, amount } = schema.parse(req.body);
      
      if (!isAddress(walletAddress)) {
        return res.status(400).json({ error: "Invalid wallet address" });
      }
      
      const amountBigInt = BigInt(amount);
      if (amountBigInt <= BigInt(0)) {
        return res.status(400).json({ error: "Invalid bet amount" });
      }
      
      // Debit balance
      const updated = await storage.debitBalance(walletAddress, amount, "bet", "pot");
      if (!updated) {
        return res.status(400).json({ error: "Insufficient balance" });
      }
      
      // Add entry to current round
      const entry = await storage.addPotEntry(potState.roundId, walletAddress, amount);
      
      // Update local state
      potState.totalPot = (BigInt(potState.totalPot) + amountBigInt).toString();
      const totalBigInt = BigInt(potState.totalPot);
      
      // Recalculate all chances
      const entries = await storage.getPotEntries(potState.roundId);
      potState.participants = entries.map(e => ({
        address: e.walletAddress,
        amount: e.amount,
        chance: Number(BigInt(e.amount) * BigInt(10000) / totalBigInt) / 100
      }));
      
      // Broadcast updated state
      io.emit("pot_state", potState);
      io.emit("pot_entry", {
        address: walletAddress,
        amount: amount,
        totalPot: potState.totalPot
      });
      
      res.json({
        success: true,
        balance: updated.balance,
        entry: {
          id: entry.id,
          amount: entry.amount,
          chance: Number(BigInt(amount) * BigInt(10000) / totalBigInt) / 100
        },
        totalPot: potState.totalPot,
        participants: potState.participants.length
      });
    } catch (err) {
      console.error("Join pot error:", err);
      res.status(500).json({ error: "Failed to join pot" });
    }
  });

  // ============ PRICE BET GAME ============
  // Real-time BTC price from Binance
  let currentBtcPrice = "0";
  let btcPriceHistory: { time: number; price: string }[] = [];
  const PRICE_HISTORY_LENGTH = 300; // 5 minutes of data at 1 second intervals
  
  // Price Bet round state
  let priceBetState = {
    roundId: 0,
    status: "betting" as "betting" | "locked" | "settling" | "settled",
    startPrice: "0",
    currentPrice: "0",
    lockAt: Date.now() + 30000,
    settleAt: Date.now() + 330000, // 5:30 total (30s betting + 5min prediction)
    countdown: 30,
    upBets: 0,
    downBets: 0,
    upStake: "0",
    downStake: "0",
  };
  
  // Fetch BTC price from multiple APIs with fallback
  async function fetchBtcPrice(): Promise<string> {
    // Try Binance first
    try {
      const response = await fetch('https://api.binance.com/api/v3/ticker/price?symbol=BTCUSDT', {
        headers: { 'Accept': 'application/json' }
      });
      if (response.ok) {
        const data = await response.json() as { price?: string };
        if (data.price) {
          const price = parseFloat(data.price).toFixed(2);
          return price;
        }
      }
    } catch (err) {
      // Try fallback
    }
    
    // Fallback to CoinGecko
    try {
      const response = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd');
      if (response.ok) {
        const data = await response.json() as { bitcoin?: { usd?: number } };
        if (data.bitcoin?.usd) {
          return data.bitcoin.usd.toFixed(2);
        }
      }
    } catch (err) {
      // Silent fail
    }
    
    return currentBtcPrice || "0";
  }
  
  // Start price feed
  async function startPriceFeed() {
    // Initial fetch
    currentBtcPrice = await fetchBtcPrice();
    priceBetState.currentPrice = currentBtcPrice;
    console.log(`[PRICE BET] Initial BTC price: $${currentBtcPrice}`);
    
    // Fetch every 2 seconds for smoother chart
    setInterval(async () => {
      const newPrice = await fetchBtcPrice();
      if (newPrice && newPrice !== "0") {
        currentBtcPrice = newPrice;
        priceBetState.currentPrice = currentBtcPrice;
      }
      
      // Add to history
      btcPriceHistory.push({ time: Date.now(), price: currentBtcPrice });
      if (btcPriceHistory.length > PRICE_HISTORY_LENGTH) {
        btcPriceHistory.shift();
      }
      
      // Broadcast to clients
      io.emit("btc_price", { price: currentBtcPrice, time: Date.now() });
    }, 2000); // Every 2 seconds
  }
  
  // Initialize first price bet round
  async function initPriceBetRound() {
    const now = Date.now();
    const lockAt = new Date(now + 15000); // 15s betting window (fast rounds like pro casinos)
    const settleAt = new Date(now + 75000); // 1:15 total (15s bet + 60s wait)
    
    const round = await storage.createPriceBetRound(lockAt, settleAt);
    
    priceBetState = {
      roundId: round.id,
      status: "betting",
      startPrice: "0",
      currentPrice: currentBtcPrice,
      lockAt: lockAt.getTime(),
      settleAt: settleAt.getTime(),
      countdown: 15,
      upBets: 0,
      downBets: 0,
      upStake: "0",
      downStake: "0",
    };
    
    console.log(`[PRICE BET] Round #${round.id} started, betting closes in 15s`);
    io.emit("price_bet_state", priceBetState);
  }
  
  // Price bet game loop
  async function runPriceBetLoop() {
    const now = Date.now();
    
    if (priceBetState.status === "betting") {
      const remaining = Math.max(0, Math.floor((priceBetState.lockAt - now) / 1000));
      priceBetState.countdown = remaining;
      priceBetState.currentPrice = currentBtcPrice;
      
      if (remaining <= 0) {
        // Lock betting only if we have a valid price from Binance
        if (!currentBtcPrice || currentBtcPrice === "0" || isNaN(parseFloat(currentBtcPrice))) {
          // No valid price - extend countdown by 1 second and retry
          priceBetState.lockAt = Date.now() + 1000;
          priceBetState.settleAt = priceBetState.settleAt + 1000;
          console.log(`[PRICE BET] Waiting for valid BTC price...`);
        } else {
          priceBetState.status = "locked";
          priceBetState.startPrice = currentBtcPrice;
          await storage.lockPriceBetRound(priceBetState.roundId, currentBtcPrice);
          console.log(`[PRICE BET] Round #${priceBetState.roundId} locked at $${parseFloat(currentBtcPrice).toFixed(2)}`);
        }
      }
    } else if (priceBetState.status === "locked") {
      const remaining = Math.max(0, Math.floor((priceBetState.settleAt - now) / 1000));
      priceBetState.countdown = remaining;
      priceBetState.currentPrice = currentBtcPrice;
      
      if (remaining <= 0) {
        // Settle round
        priceBetState.status = "settling";
        const settlePrice = currentBtcPrice;
        const startPrice = parseFloat(priceBetState.startPrice);
        const endPrice = parseFloat(settlePrice);
        
        // Handle tie case (prices equal) - treat as push, refund all bets
        const isTie = Math.abs(endPrice - startPrice) < 0.01; // Within 1 cent tolerance
        const winDirection = isTie ? "tie" : (endPrice > startPrice ? "up" : "down");
        
        await storage.settlePriceBetRound(priceBetState.roundId, settlePrice, winDirection);
        
        // Resolve all bets
        const bets = await storage.getPriceBetsForRound(priceBetState.roundId);
        for (const bet of bets) {
          if (isTie) {
            // Tie = refund 95% of stake (0.95x)
            const refundAmount = (BigInt(bet.stake) * BigInt(95) / BigInt(100)).toString();
            await storage.resolvePriceBet(bet.id, "push", refundAmount);
            await storage.creditBalance(bet.walletAddress, refundAmount, "refund", undefined, "price_bet_tie");
          } else {
            const isWinner = bet.direction === winDirection;
            const payout = isWinner ? (BigInt(bet.stake) * BigInt(195) / BigInt(100)).toString() : "0";
            
            await storage.resolvePriceBet(bet.id, isWinner ? "win" : "lose", payout);
            
            if (isWinner) {
              await storage.creditBalance(bet.walletAddress, payout, "win", undefined, "price_bet");
            }
          }
        }
        
        console.log(`[PRICE BET] Round #${priceBetState.roundId} settled: $${startPrice.toFixed(2)} -> $${endPrice.toFixed(2)} (${winDirection}${isTie ? ' - all refunded' : ' wins'})`);
        
        priceBetState.status = "settled";
        io.emit("price_bet_result", {
          roundId: priceBetState.roundId,
          startPrice: priceBetState.startPrice,
          settlePrice: settlePrice,
          winDirection: winDirection
        });
        
        // Start new round after 3 seconds
        setTimeout(async () => {
          await initPriceBetRound();
        }, 3000);
      }
    } else if (priceBetState.status === "settling" || priceBetState.status === "settled") {
      // Keep emitting state during settling/settled phase
      priceBetState.currentPrice = currentBtcPrice;
    }
    
    io.emit("price_bet_state", priceBetState);
  }
  
  // Start price bet system
  startPriceFeed();
  initPriceBetRound();
  setInterval(runPriceBetLoop, 1000);
  
  // Price bet API endpoints
  app.get("/api/price-bet/state", async (_req, res) => {
    res.json({
      ...priceBetState,
      priceHistory: btcPriceHistory.slice(-60) // Last 60 seconds
    });
  });
  
  app.get("/api/price-bet/history", async (_req, res) => {
    try {
      const history = await storage.getRecentPriceBetHistory(10);
      res.json(history);
    } catch (err) {
      res.status(500).json({ error: "Failed to get history" });
    }
  });
  
  app.post("/api/price-bet/bet", async (req, res) => {
    try {
      const schema = z.object({
        walletAddress: z.string(),
        direction: z.enum(["up", "down"]),
        stake: z.string()
      });
      
      const { walletAddress, direction, stake } = schema.parse(req.body);
      
      // Check if betting is open
      if (priceBetState.status !== "betting") {
        return res.status(400).json({ error: "Betting is closed for this round" });
      }
      
      // Check if user already bet this round
      const existingBet = await storage.getUserPriceBetForRound(priceBetState.roundId, walletAddress);
      if (existingBet) {
        return res.status(400).json({ error: "Already placed a bet this round" });
      }
      
      const stakeBigInt = BigInt(stake);
      if (stakeBigInt <= BigInt(0)) {
        return res.status(400).json({ error: "Invalid stake amount" });
      }
      
      // Debit balance
      const updated = await storage.debitBalance(walletAddress, stake, "bet", "price_bet");
      if (!updated) {
        return res.status(400).json({ error: "Insufficient balance" });
      }
      
      // Place bet
      const bet = await storage.placePriceBet(priceBetState.roundId, walletAddress, direction, stake);
      
      // Update local state
      if (direction === "up") {
        priceBetState.upBets++;
        priceBetState.upStake = (BigInt(priceBetState.upStake) + stakeBigInt).toString();
      } else {
        priceBetState.downBets++;
        priceBetState.downStake = (BigInt(priceBetState.downStake) + stakeBigInt).toString();
      }
      
      io.emit("price_bet_state", priceBetState);
      
      res.json({
        success: true,
        balance: updated.balance,
        bet: {
          id: bet.id,
          direction: bet.direction,
          stake: bet.stake,
          potentialWin: (BigInt(stake) * BigInt(195) / BigInt(100)).toString()
        }
      });
    } catch (err) {
      console.error("Price bet error:", err);
      res.status(500).json({ error: "Failed to place bet" });
    }
  });

  // ========== DICE ROLL GAME (Provably Fair) ==========
  
  // Per-user dice seeds and nonces
  const diceUserSeeds = new Map<string, { serverSeed: string; serverSeedHash: string; clientSeed: string; nonce: number }>();
  
  function getDiceUserSeed(walletAddress: string) {
    const addr = walletAddress.toLowerCase();
    if (!diceUserSeeds.has(addr)) {
      const serverSeed = crypto.randomBytes(32).toString('hex');
      const serverSeedHash = crypto.createHash('sha256').update(serverSeed).digest('hex');
      diceUserSeeds.set(addr, {
        serverSeed,
        serverSeedHash,
        clientSeed: crypto.randomBytes(16).toString('hex'),
        nonce: 0
      });
    }
    return diceUserSeeds.get(addr)!;
  }
  
  function generateDiceResult(serverSeed: string, clientSeed: string, nonce: number): number {
    const combined = `${serverSeed}:${clientSeed}:${nonce}`;
    const hash = crypto.createHash('sha256').update(combined).digest('hex');
    // Use first 8 hex chars -> 0-4294967295, then mod 100 for 0-99
    const roll = parseInt(hash.slice(0, 8), 16) % 100;
    return roll;
  }
  
  // Get current dice seed info
  app.get("/api/dice/seed", async (req, res) => {
    const walletAddress = req.query.wallet as string;
    if (!walletAddress) {
      return res.json({ serverSeedHash: null, clientSeed: null, nonce: null });
    }
    const seed = getDiceUserSeed(walletAddress);
    res.json({
      serverSeedHash: seed.serverSeedHash,
      clientSeed: seed.clientSeed,
      nonce: seed.nonce
    });
  });
  
  // Update client seed
  app.post("/api/dice/seed", async (req, res) => {
    try {
      const schema = z.object({
        walletAddress: z.string(),
        clientSeed: z.string().min(1).max(64)
      });
      const { walletAddress, clientSeed } = schema.parse(req.body);
      const seed = getDiceUserSeed(walletAddress);
      seed.clientSeed = clientSeed;
      res.json({ success: true, clientSeed });
    } catch (err) {
      res.status(400).json({ error: "Invalid request" });
    }
  });
  
  // Rotate server seed (reveals old, generates new)
  app.post("/api/dice/rotate", async (req, res) => {
    try {
      const schema = z.object({ walletAddress: z.string() });
      const { walletAddress } = schema.parse(req.body);
      
      const seed = getDiceUserSeed(walletAddress);
      const oldServerSeed = seed.serverSeed;
      
      // Generate new seed
      seed.serverSeed = crypto.randomBytes(32).toString('hex');
      seed.serverSeedHash = crypto.createHash('sha256').update(seed.serverSeed).digest('hex');
      seed.nonce = 0;
      
      res.json({
        success: true,
        revealedServerSeed: oldServerSeed,
        newServerSeedHash: seed.serverSeedHash
      });
    } catch (err) {
      res.status(400).json({ error: "Invalid request" });
    }
  });
  
  // Get dice bet history
  app.get("/api/dice/history", async (req, res) => {
    try {
      const walletAddress = req.query.wallet as string;
      if (walletAddress) {
        // NORMALIZE: Always use lowercase for address queries
        const bets = await storage.getRecentDiceBets(walletAddress.toLowerCase(), 20);
        res.json(bets);
      } else {
        const bets = await storage.getAllRecentDiceBets(20);
        res.json(bets);
      }
    } catch (err) {
      res.status(500).json({ error: "Failed to fetch history" });
    }
  });
  
  // Place dice bet
  app.post("/api/dice/bet", async (req, res) => {
    try {
      const schema = z.object({
        walletAddress: z.string(),
        stake: z.string(),
        target: z.number().int().min(1).max(98) // Roll under this to win
      });
      const { walletAddress, stake, target } = schema.parse(req.body);
      
      // Validate stake
      const stakeBigInt = BigInt(stake);
      if (stakeBigInt <= BigInt(0)) {
        return res.status(400).json({ error: "Invalid stake amount" });
      }
      
      // Debit balance
      const updated = await storage.debitBalance(walletAddress, stake, "bet", "dice");
      if (!updated) {
        return res.status(400).json({ error: "Insufficient balance" });
      }
      
      // Get user's seed
      const seed = getDiceUserSeed(walletAddress);
      const currentNonce = seed.nonce;
      seed.nonce++;
      
      // Generate provably fair result
      const diceResult = generateDiceResult(seed.serverSeed, seed.clientSeed, currentNonce);
      
      // Calculate multiplier: (99 / target) * 0.99 (1% house edge)
      const multiplier = ((99 / target) * 0.99).toFixed(4);
      const won = diceResult < target;
      
      let payout: string | null = null;
      let finalBalance = updated.balance;
      
      if (won) {
        // Payout = stake * multiplier
        const payoutBigInt = BigInt(Math.floor(Number(stakeBigInt) * parseFloat(multiplier)));
        payout = payoutBigInt.toString();
        await storage.creditBalance(walletAddress, payout, "win", undefined, "dice");
        finalBalance = (BigInt(updated.balance) + payoutBigInt).toString();
      }
      
      // Store bet with all provably fair data
      const bet = await storage.createDiceBet({
        walletAddress,
        stake,
        target: target.toString(),
        multiplier,
        diceResult: diceResult.toString(),
        payout,
        result: won ? "win" : "lose",
        serverSeed: seed.serverSeed,
        serverSeedHash: seed.serverSeedHash,
        clientSeed: seed.clientSeed,
        nonce: currentNonce.toString()
      });
      
      // Dice is individual game - no broadcast needed
      
      res.json({
        success: true,
        betId: bet.id,
        diceResult,
        target,
        multiplier: parseFloat(multiplier),
        won,
        payout,
        balance: finalBalance,
        // Return seed info for verification
        serverSeed: seed.serverSeed,
        serverSeedHash: seed.serverSeedHash,
        clientSeed: seed.clientSeed,
        nonce: currentNonce
      });
    } catch (err) {
      console.error("Dice bet error:", err);
      res.status(500).json({ error: "Failed to place bet" });
    }
  });

  return httpServer;
}
