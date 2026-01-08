import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";

async function seedDatabase() {
  const existing = await storage.getGreetings();
  if (existing.length === 0) {
    await storage.createGreeting({ name: "Replit", message: "Welcome to your new app!" });
    await storage.createGreeting({ name: "Guest", message: "This guestbook is working!" });
  }
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  await seedDatabase();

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
