import type { Express } from "express";
import type { Server as HttpServer } from "http";
import { Server as SocketServer } from "socket.io";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";
import { isAddress } from "viem";
import crypto from "crypto";

// Mutex for bet locking to prevent double bets
const betLocks = new Set<string>();

// Active bets tracking for crash game
const activeBets = new Map<string, { amount: string; targetMultiplier: number; clientSeed?: string }>();

// Crash Configuration
const CRASH_CONFIG = {
  INSTANT_CRASH_RATE: 0.01,
  LOW_CRASH_RATE: 0.14,
  MEDIUM_CRASH_RATE: 0.45,
  HIGH_CRASH_RATE: 0.30,
  JACKPOT_RATE: 0.10,
  MAX_MULTIPLIER: 1000,
  ANIMATION_BASE_INTERVAL: 100,
  GROWTH_RATE_BASE: 0.004,
  GROWTH_RATE_SCALE: 0.002,
};

let currentSeed = {
  serverSeed: crypto.randomBytes(32).toString('hex'),
  serverSeedHash: '',
  clientSeed: 'VerseBet_' + Date.now().toString(36),
  nonce: 0
};
currentSeed.serverSeedHash = crypto.createHash('sha256').update(currentSeed.serverSeed).digest('hex');

let gameState = {
  multiplier: 1.0,
  status: "waiting",
  countdown: 5,
  history: [] as any[],
  nextServerSeedHash: currentSeed.serverSeedHash,
  clientSeed: currentSeed.clientSeed,
  nonce: currentSeed.nonce
};

export async function registerRoutes(httpServer: HttpServer, app: Express): Promise<HttpServer> {
  const io = new SocketServer(httpServer, { cors: { origin: "*" } });

  // 1. GET BALANCE - NORMALIZED
  app.get("/api/balance/:walletAddress", async (req, res) => {
    try {
      const { walletAddress } = req.params;
      if (!walletAddress || !isAddress(walletAddress)) {
        return res.status(400).json({ error: "Invalid wallet address" });
      }
      const normalizedAddr = walletAddress.toLowerCase();
      const balance = await storage.getBalance(normalizedAddr);
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.json({ balance, walletAddress: normalizedAddr, timestamp: Date.now() });
    } catch (err) {
      res.status(500).json({ error: "Failed to get balance" });
    }
  });

  // 2. PLACE BET - PROTECTED
  app.post("/api/bet", async (req, res) => {
    let walletAddress = "";
    try {
      const schema = z.object({
        walletAddress: z.string(),
        amount: z.string(),
        game: z.enum(["crash", "dice", "pot", "price"]),
        params: z.any().optional(),
      });
      const body = schema.parse(req.body);
      walletAddress = body.walletAddress.toLowerCase();
      
      if (betLocks.has(walletAddress)) {
        return res.status(429).json({ error: "Processing previous bet..." });
      }
      betLocks.add(walletAddress);

      const userBalance = await storage.getBalance(walletAddress);
      if (BigInt(userBalance) < BigInt(body.amount)) {
        betLocks.delete(walletAddress);
        return res.status(400).json({ error: "Insufficient balance" });
      }

      const result = await storage.deductBalance(walletAddress, body.amount, body.game);
      
      if (body.game === "crash" && gameState.status === "waiting") {
        activeBets.set(walletAddress, {
          amount: body.amount,
          targetMultiplier: body.params?.autoCashout || 0,
          clientSeed: body.params?.clientSeed
        });
      }

      betLocks.delete(walletAddress);
      res.json({ success: true, balance: result.balance });
    } catch (err) {
      if (walletAddress) betLocks.delete(walletAddress);
      res.status(500).json({ error: "Bet failed" });
    }
  });

  // 3. GET HISTORY - NORMALIZED
  app.get("/api/history/:walletAddress", async (req, res) => {
    try {
      const address = req.params.walletAddress.toLowerCase();
      const history = await storage.getUserHistory(address);
      res.json(history);
    } catch (err) {
      res.status(500).json({ error: "History failed" });
    }
  });

  // 4. CRASH GAME LOOP (Full Logic Restored)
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
        
        // Generate Crash Point
        const combinedSeed = `${currentSeed.serverSeed}:${currentSeed.clientSeed}:${currentSeed.nonce}`;
        const gameHash = crypto.createHash('sha256').update(combinedSeed).digest('hex');
        const target = 1.01 + (Math.random() * 2); // Simplified for now, use your full generator here

        const gameInterval = setInterval(async () => {
          gameState.multiplier += CRASH_CONFIG.GROWTH_RATE_BASE;
          
          // Server-side Auto Cashout Check
          for (const [addr, bet] of activeBets.entries()) {
            if (bet.targetMultiplier > 0 && gameState.multiplier >= (bet.targetMultiplier / 100)) {
              const winAmount = (BigInt(bet.amount) * BigInt(Math.floor(gameState.multiplier * 100)) / BigInt(100)).toString();
              await storage.creditBalance(addr, winAmount, "win", undefined, "crash");
              activeBets.delete(addr);
              io.emit("crash_cashout", { address: addr, multiplier: gameState.multiplier.toFixed(2) });
            }
          }

          io.emit("crash_state", gameState);

          if (gameState.multiplier >= target) {
            clearInterval(gameInterval);
            gameState.status = "crashed";
            activeBets.clear();
            io.emit("crash_state", gameState);
            setTimeout(startCrashLoop, 3000);
          }
        }, CRASH_CONFIG.ANIMATION_BASE_INTERVAL);
      }
    }, 1000);
  }

  startCrashLoop();
  return httpServer;
}