import { db } from "./db";
import { greetings, type InsertGreeting, type Greeting, crashHistory, type CrashHistory, type InsertCrashHistory, userBalances, type UserBalance, balanceTransactions, type BalanceTransaction, type InsertBalanceTransaction, pendingWithdrawals, type PendingWithdrawal } from "@shared/schema";
import { desc, eq, sql } from "drizzle-orm";

export interface IStorage {
  getGreetings(): Promise<Greeting[]>;
  createGreeting(greeting: InsertGreeting): Promise<Greeting>;
  getCrashHistory(): Promise<CrashHistory[]>;
  addCrashResult(result: InsertCrashHistory): Promise<CrashHistory>;
  
  // Balance operations
  getBalance(walletAddress: string): Promise<string>;
  getOrCreateBalance(walletAddress: string): Promise<UserBalance>;
  creditBalance(walletAddress: string, amount: string, type: string, txHash?: string, game?: string): Promise<UserBalance>;
  debitBalance(walletAddress: string, amount: string, type: string, game?: string): Promise<UserBalance | null>;
  getTransactions(walletAddress: string): Promise<BalanceTransaction[]>;
  
  // Pending withdrawals
  createPendingWithdrawal(walletAddress: string, amount: string): Promise<PendingWithdrawal>;
  getPendingWithdrawals(): Promise<PendingWithdrawal[]>;
  completeWithdrawal(id: number, txHash: string): Promise<PendingWithdrawal | null>;
  cancelWithdrawal(id: number): Promise<PendingWithdrawal | null>;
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

  async getBalance(walletAddress: string): Promise<string> {
    const addr = walletAddress.toLowerCase();
    const [user] = await db.select().from(userBalances).where(eq(userBalances.walletAddress, addr));
    return user?.balance || "0";
  }

  async getOrCreateBalance(walletAddress: string): Promise<UserBalance> {
    const addr = walletAddress.toLowerCase();
    const [existing] = await db.select().from(userBalances).where(eq(userBalances.walletAddress, addr));
    if (existing) return existing;
    
    const [created] = await db.insert(userBalances).values({
      walletAddress: addr,
      balance: "0",
    }).returning();
    return created;
  }

  async creditBalance(walletAddress: string, amount: string, type: string, txHash?: string, game?: string): Promise<UserBalance> {
    const addr = walletAddress.toLowerCase();
    await this.getOrCreateBalance(addr);
    
    // Add to balance
    const [updated] = await db.update(userBalances)
      .set({ 
        balance: sql`(CAST(${userBalances.balance} AS NUMERIC) + ${amount})::TEXT`,
        updatedAt: new Date()
      })
      .where(eq(userBalances.walletAddress, addr))
      .returning();
    
    // Log transaction
    await db.insert(balanceTransactions).values({
      walletAddress: addr,
      type,
      amount,
      txHash: txHash || null,
      game: game || null,
    });
    
    return updated;
  }

  async debitBalance(walletAddress: string, amount: string, type: string, game?: string): Promise<UserBalance | null> {
    const addr = walletAddress.toLowerCase();
    const currentBalance = await this.getBalance(addr);
    
    // Check if sufficient balance
    if (BigInt(currentBalance) < BigInt(amount)) {
      return null; // Insufficient balance
    }
    
    // Deduct from balance
    const [updated] = await db.update(userBalances)
      .set({ 
        balance: sql`(CAST(${userBalances.balance} AS NUMERIC) - ${amount})::TEXT`,
        updatedAt: new Date()
      })
      .where(eq(userBalances.walletAddress, addr))
      .returning();
    
    // Log transaction
    await db.insert(balanceTransactions).values({
      walletAddress: addr,
      type,
      amount: `-${amount}`,
      game: game || null,
    });
    
    return updated;
  }

  async getTransactions(walletAddress: string): Promise<BalanceTransaction[]> {
    const addr = walletAddress.toLowerCase();
    return await db.select().from(balanceTransactions)
      .where(eq(balanceTransactions.walletAddress, addr))
      .orderBy(desc(balanceTransactions.id))
      .limit(50);
  }

  async createPendingWithdrawal(walletAddress: string, amount: string): Promise<PendingWithdrawal> {
    const addr = walletAddress.toLowerCase();
    const [withdrawal] = await db.insert(pendingWithdrawals).values({
      walletAddress: addr,
      amount,
    }).returning();
    return withdrawal;
  }

  async getPendingWithdrawals(): Promise<PendingWithdrawal[]> {
    return await db.select().from(pendingWithdrawals)
      .where(eq(pendingWithdrawals.status, "pending"))
      .orderBy(desc(pendingWithdrawals.id));
  }

  async completeWithdrawal(id: number, txHash: string): Promise<PendingWithdrawal | null> {
    const [updated] = await db.update(pendingWithdrawals)
      .set({ 
        status: "completed", 
        txHash,
        processedAt: new Date()
      })
      .where(eq(pendingWithdrawals.id, id))
      .returning();
    return updated || null;
  }

  async cancelWithdrawal(id: number): Promise<PendingWithdrawal | null> {
    // Get withdrawal first to refund
    const [withdrawal] = await db.select().from(pendingWithdrawals).where(eq(pendingWithdrawals.id, id));
    if (!withdrawal || withdrawal.status !== "pending") return null;
    
    // Refund balance
    await this.creditBalance(withdrawal.walletAddress, withdrawal.amount, "refund", undefined, "withdrawal_cancelled");
    
    // Mark as cancelled
    const [updated] = await db.update(pendingWithdrawals)
      .set({ 
        status: "cancelled",
        processedAt: new Date()
      })
      .where(eq(pendingWithdrawals.id, id))
      .returning();
    return updated || null;
  }
}

export const storage = new DatabaseStorage();
