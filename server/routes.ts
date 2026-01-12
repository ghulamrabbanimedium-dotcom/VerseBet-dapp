import type { Express } from "express";
import type { Server as HttpServer } from "http";
import { Server as SocketServer } from "socket.io";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";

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

  return httpServer;
}
