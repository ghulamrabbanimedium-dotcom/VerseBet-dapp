import type { Express } from "express";
import type { Server as HttpServer } from "http";
import { Server as SocketServer } from "socket.io";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";
import { ethers } from "ethers";

// Vault contract address on Polygon (V2 - user-initiated withdrawals)
const VAULT_ADDRESS = "0xdC7ABFc9912ee404Caf9057b27CB83Ac233609A6";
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

// Active bets tracking for crash game
const activeBets = new Map<string, { amount: string; targetMultiplier: number }>();

let gameState = {
  multiplier: 1.0,
  status: "waiting", // waiting, playing, crashed
  countdown: 5,
  history: [] as any[],
};

export async function registerRoutes(
  httpServer: HttpServer,
  app: Express
): Promise<HttpServer> {
  const io = new SocketServer(httpServer, {
    cors: { origin: "*" },
  });

  // Load history from DB
  const history = await storage.getCrashHistory();
  gameState.history = history.map(h => ({ multiplier: h.multiplier, timestamp: h.timestamp }));

  function startCrashLoop() {
    gameState.status = "waiting";
    gameState.countdown = 5;
    gameState.multiplier = 1.0;

    const waitInterval = setInterval(() => {
      gameState.countdown--;
      io.emit("crash_state", gameState);
      if (gameState.countdown <= 0) {
        clearInterval(waitInterval);
        gameState.status = "playing";
        const target = 1.05 + Math.random() * 9;
        
        const gameInterval = setInterval(async () => {
          gameState.multiplier += 0.003 + (gameState.multiplier * 0.001);
          io.emit("crash_state", gameState);
          
          if (gameState.multiplier >= target) {
            clearInterval(gameInterval);
            gameState.status = "crashed";
            const crashVal = gameState.multiplier.toFixed(2);
            const newResult = { multiplier: crashVal, timestamp: new Date().toISOString() };
            
            gameState.history.unshift(newResult);
            if (gameState.history.length > 10) gameState.history.pop();
            
            // Save to DB
            try {
              await storage.addCrashResult(newResult);
            } catch (e) {
              console.error("Failed to save crash result:", e);
            }
            
            io.emit("crash_state", gameState);
            setTimeout(startCrashLoop, 3000);
          }
        }, 100);
      }
    }, 1000);
  }

  startCrashLoop();

  io.on("connection", (socket) => {
    socket.emit("crash_state", gameState);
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

  // ============ INTERNAL BALANCE API ============

  // Get balance for wallet
  app.get("/api/balance/:walletAddress", async (req, res) => {
    try {
      const { walletAddress } = req.params;
      if (!walletAddress || !ethers.isAddress(walletAddress)) {
        return res.status(400).json({ error: "Invalid wallet address" });
      }
      const balance = await storage.getBalance(walletAddress);
      res.json({ balance, walletAddress: walletAddress.toLowerCase() });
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
      
      if (!ethers.isAddress(walletAddress)) {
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
      
      if (!ethers.isAddress(walletAddress)) {
        return res.status(400).json({ error: "Invalid wallet address" });
      }
      
      // Validate amount
      const amountBigInt = BigInt(amount);
      if (amountBigInt <= BigInt(0)) {
        return res.status(400).json({ error: "Invalid bet amount" });
      }
      
      // Debit balance (server-side validation)
      const updated = await storage.debitBalance(walletAddress, amount, "bet", game);
      if (!updated) {
        return res.status(400).json({ error: "Insufficient balance" });
      }
      
      // Handle game-specific logic
      let result: any = { success: true, balance: updated.balance };
      
      if (game === "crash") {
        // Store active bet for crash game
        const targetMultiplier = params?.targetMultiplier || 200;
        activeBets.set(walletAddress.toLowerCase(), { amount, targetMultiplier });
        result.message = "Bet placed for crash game";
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
      const bet = activeBets.get(addr);
      
      if (!bet) {
        return res.status(400).json({ error: "No active bet" });
      }
      
      if (gameState.status !== "playing") {
        return res.status(400).json({ error: "Game not in progress" });
      }
      
      // Calculate winnings based on current multiplier
      const multiplier = Math.floor(gameState.multiplier * 100);
      const winAmount = (BigInt(bet.amount) * BigInt(multiplier) / BigInt(100)).toString();
      
      await storage.creditBalance(walletAddress, winAmount, "win", undefined, "crash");
      activeBets.delete(addr);
      
      const balance = await storage.getBalance(walletAddress);
      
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

  // Automatic withdrawal using hot wallet
  app.post("/api/withdraw", async (req, res) => {
    try {
      const schema = z.object({
        walletAddress: z.string(),
        amount: z.string(),
      });
      const { walletAddress, amount } = schema.parse(req.body);
      
      if (!ethers.isAddress(walletAddress)) {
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
      
      // Calculate total debit (amount + fee)
      const feeBigInt = BigInt(WITHDRAWAL_FEE_VERSE);
      const totalDebit = (amountBigInt + feeBigInt).toString();
      
      // Debit balance (amount + fee)
      const updated = await storage.debitBalance(walletAddress, totalDebit, "withdraw");
      if (!updated) {
        return res.status(400).json({ error: "Insufficient balance (need amount + 5 VERSE fee)" });
      }
      
      try {
        // Connect to Polygon and send tokens from vault
        const provider = new ethers.JsonRpcProvider(POLYGON_RPC);
        const wallet = new ethers.Wallet(privateKey, provider);
        const vault = new ethers.Contract(VAULT_ADDRESS, VAULT_ABI, wallet);
        
        console.log(`Processing automatic withdrawal: ${amount} to ${walletAddress}`);
        
        // Call vault's withdraw function
        const tx = await vault.withdraw(walletAddress, amount);
        const receipt = await tx.wait();
        
        console.log(`Withdrawal successful! TxHash: ${receipt.hash}`);
        
        // Record the completed withdrawal
        const withdrawal = await storage.createPendingWithdrawal(walletAddress, amount);
        await storage.completeWithdrawal(withdrawal.id, receipt.hash);
        
        res.json({ 
          success: true, 
          balance: updated.balance,
          txHash: receipt.hash,
          message: "Withdrawal successful! Tokens sent to your wallet."
        });
      } catch (txErr: any) {
        console.error("Blockchain transaction failed:", txErr);
        
        // Refund the balance if transaction fails
        await storage.creditBalance(walletAddress, amount, "refund", undefined, "withdrawal_failed");
        
        res.status(500).json({ 
          error: "Withdrawal failed - balance refunded", 
          details: txErr.message 
        });
      }
    } catch (err) {
      console.error("Withdraw error:", err);
      res.status(500).json({ error: "Failed to process withdrawal" });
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
      if (walletAddress && ethers.isAddress(walletAddress)) {
        const balance = await storage.getBalance(walletAddress);
        socket.emit("balance_update", { balance });
      }
    });
  });

  return httpServer;
}
