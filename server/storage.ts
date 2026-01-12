import { db } from "./db";
import { greetings, type InsertGreeting, type Greeting, crashHistory, type CrashHistory, type InsertCrashHistory } from "@shared/schema";
import { desc } from "drizzle-orm";

export interface IStorage {
  getGreetings(): Promise<Greeting[]>;
  createGreeting(greeting: InsertGreeting): Promise<Greeting>;
  getCrashHistory(): Promise<CrashHistory[]>;
  addCrashResult(result: InsertCrashHistory): Promise<CrashHistory>;
}

export class DatabaseStorage implements IStorage {
  async getGreetings(): Promise<Greeting[]> {
    return await db.select().from(greetings).orderBy(greetings.id);
  }

  async createGreeting(insertGreeting: InsertGreeting): Promise<Greeting> {
    const [greeting] = await db
      .insert(greetings)
      .values(insertGreeting)
      .returning();
    return greeting;
  }

  async getCrashHistory(): Promise<CrashHistory[]> {
    return await db.select().from(crashHistory).orderBy(desc(crashHistory.id)).limit(10);
  }

  async addCrashResult(insertResult: InsertCrashHistory): Promise<CrashHistory> {
    const [result] = await db
      .insert(crashHistory)
      .values(insertResult)
      .returning();
    return result;
  }
}

export const storage = new DatabaseStorage();
