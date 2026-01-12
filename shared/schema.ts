import { pgTable, text, serial } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const greetings = pgTable("greetings", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  message: text("message").notNull(),
});

export const insertGreetingSchema = createInsertSchema(greetings).pick({
  name: true,
  message: true,
});

export const crashHistory = pgTable("crash_history", {
  id: serial("id").primaryKey(),
  multiplier: text("multiplier").notNull(),
  timestamp: text("timestamp").notNull(),
});

export const insertCrashHistorySchema = createInsertSchema(crashHistory).pick({
  multiplier: true,
  timestamp: true,
});

export type CrashHistory = typeof crashHistory.$inferSelect;
export type InsertCrashHistory = z.infer<typeof insertCrashHistorySchema>;
