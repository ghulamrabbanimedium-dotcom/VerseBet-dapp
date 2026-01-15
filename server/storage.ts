import { db } from "./db";
import { greetings, type InsertGreeting, type Greeting, crashHistory, type CrashHistory, type InsertCrashHistory, userBalances, type UserBalance, balanceTransactions, type BalanceTransaction, type InsertBalanceTransaction, pendingWithdrawals, type PendingWithdrawal, potRounds, type PotRound, potEntries, type PotEntry, priceBetRounds, type PriceBetRound, priceBets, type PriceBet, diceBets, type DiceBet } from "@shared/schema";
import { desc, eq, sql, and, ne } from "drizzle-orm";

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
  
  // Lucky Pot operations
  getActivePotRound(): Promise<PotRound | null>;
  createPotRound(serverSeed: string, serverSeedHash: string): Promise<PotRound>;
  addPotEntry(roundId: number, walletAddress: string, amount: string): Promise<PotEntry>;
  getPotEntries(roundId: number): Promise<PotEntry[]>;
  completePotRound(roundId: number, winnerAddress: string, winnerAmount: string, winnerChance: string): Promise<PotRound | null>;
  getRecentPotWinners(limit: number): Promise<PotRound[]>;
  
  // Price Bet operations
  getActivePriceBetRound(): Promise<PriceBetRound | null>;
  createPriceBetRound(lockAt: Date, settleAt: Date): Promise<PriceBetRound>;
  lockPriceBetRound(roundId: number, startPrice: string): Promise<PriceBetRound | null>;
  settlePriceBetRound(roundId: number, settlePrice: string, winDirection: string): Promise<PriceBetRound | null>;
  placePriceBet(roundId: number, walletAddress: string, direction: string, stake: string): Promise<PriceBet>;
  getPriceBetsForRound(roundId: number): Promise<PriceBet[]>;
  getUserPriceBetForRound(roundId: number, walletAddress: string): Promise<PriceBet | null>;
  resolvePriceBet(betId: number, result: string, payout: string): Promise<PriceBet | null>;
  getRecentPriceBetHistory(limit: number): Promise<PriceBetRound[]>;
  
  // Dice Bet operations
  createDiceBet(data: {
    walletAddress: string;
    stake: string;
    target: string;
    multiplier: string;
    diceResult: string;
    payout: string | null;
    result: string;
    serverSeed: string;
    serverSeedHash: string;
    clientSeed: string;
    nonce: string;
  }): Promise<DiceBet>;
  getRecentDiceBets(walletAddress: string, limit: number): Promise<DiceBet[]>;
  getAllRecentDiceBets(limit: number): Promise<DiceBet[]>;
  getPriceBetsForUser(walletAddress: string, limit: number): Promise<PriceBet[]>;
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
    const [user] = await db.select().from(userBalances).where(eq(userBalances.walletAddress, addr));
    if (!user) return null;
    
    const balance = BigInt(user.balance);
    const debit = BigInt(amount);
    
    if (balance < debit) return null;
    
    const newBalance = (balance - debit).toString();
    const [updated] = await db.update(userBalances)
      .set({ 
        balance: newBalance,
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

  // Lucky Pot operations
  async getActivePotRound(): Promise<PotRound | null> {
    const [round] = await db.select().from(potRounds)
      .where(eq(potRounds.status, "active"))
      .orderBy(desc(potRounds.id))
      .limit(1);
    return round || null;
  }

  async createPotRound(serverSeed: string, serverSeedHash: string): Promise<PotRound> {
    const [round] = await db.insert(potRounds).values({
      status: "active",
      totalPot: "0",
      serverSeed,
      serverSeedHash,
    }).returning();
    return round;
  }

  async addPotEntry(roundId: number, walletAddress: string, amount: string): Promise<PotEntry> {
    const addr = walletAddress.toLowerCase();
    
    // Add entry
    const [entry] = await db.insert(potEntries).values({
      roundId,
      walletAddress: addr,
      amount,
    }).returning();
    
    // Update total pot
    await db.update(potRounds)
      .set({ 
        totalPot: sql`(CAST(${potRounds.totalPot} AS NUMERIC) + ${amount})::TEXT`
      })
      .where(eq(potRounds.id, roundId));
    
    return entry;
  }

  async getPotEntries(roundId: number): Promise<PotEntry[]> {
    return await db.select().from(potEntries)
      .where(eq(potEntries.roundId, roundId))
      .orderBy(desc(potEntries.createdAt));
  }

  async completePotRound(roundId: number, winnerAddress: string, winnerAmount: string, winnerChance: string): Promise<PotRound | null> {
    const [updated] = await db.update(potRounds)
      .set({ 
        status: "completed",
        winnerAddress: winnerAddress.toLowerCase(),
        winnerAmount,
        winnerChance,
        endedAt: new Date()
      })
      .where(eq(potRounds.id, roundId))
      .returning();
    return updated || null;
  }

  async getRecentPotWinners(limit: number): Promise<PotRound[]> {
    return await db.select().from(potRounds)
      .where(eq(potRounds.status, "completed"))
      .orderBy(desc(potRounds.endedAt))
      .limit(limit);
  }

  // Price Bet operations
  async getActivePriceBetRound(): Promise<PriceBetRound | null> {
    const [round] = await db.select().from(priceBetRounds)
      .where(ne(priceBetRounds.status, "settled"))
      .orderBy(desc(priceBetRounds.id))
      .limit(1);
    return round || null;
  }

  async createPriceBetRound(lockAt: Date, settleAt: Date): Promise<PriceBetRound> {
    const [round] = await db.insert(priceBetRounds).values({
      status: "betting",
      lockAt,
      settleAt,
    }).returning();
    return round;
  }

  async lockPriceBetRound(roundId: number, startPrice: string): Promise<PriceBetRound | null> {
    const [updated] = await db.update(priceBetRounds)
      .set({ status: "locked", startPrice })
      .where(eq(priceBetRounds.id, roundId))
      .returning();
    return updated || null;
  }

  async settlePriceBetRound(roundId: number, settlePrice: string, winDirection: string): Promise<PriceBetRound | null> {
    const [updated] = await db.update(priceBetRounds)
      .set({ status: "settled", settlePrice, winDirection })
      .where(eq(priceBetRounds.id, roundId))
      .returning();
    return updated || null;
  }

  async placePriceBet(roundId: number, walletAddress: string, direction: string, stake: string): Promise<PriceBet> {
    const addr = walletAddress.toLowerCase();
    const [bet] = await db.insert(priceBets).values({
      roundId,
      walletAddress: addr,
      direction,
      stake,
    }).returning();
    return bet;
  }

  async getPriceBetsForRound(roundId: number): Promise<PriceBet[]> {
    return await db.select().from(priceBets)
      .where(eq(priceBets.roundId, roundId))
      .orderBy(desc(priceBets.placedAt));
  }

  async getUserPriceBetForRound(roundId: number, walletAddress: string): Promise<PriceBet | null> {
    const addr = walletAddress.toLowerCase();
    const [bet] = await db.select().from(priceBets)
      .where(and(eq(priceBets.roundId, roundId), eq(priceBets.walletAddress, addr)));
    return bet || null;
  }

  async resolvePriceBet(betId: number, result: string, payout: string): Promise<PriceBet | null> {
    const [updated] = await db.update(priceBets)
      .set({ result, payout, resolvedAt: new Date() })
      .where(eq(priceBets.id, betId))
      .returning();
    return updated || null;
  }

  async getRecentPriceBetHistory(limit: number): Promise<PriceBetRound[]> {
    return await db.select().from(priceBetRounds)
      .where(eq(priceBetRounds.status, "settled"))
      .orderBy(desc(priceBetRounds.id))
      .limit(limit);
  }

  // Dice Bet implementations
  async createDiceBet(data: {
    walletAddress: string;
    stake: string;
    target: string;
    multiplier: string;
    diceResult: string;
    payout: string | null;
    result: string;
    serverSeed: string;
    serverSeedHash: string;
    clientSeed: string;
    nonce: string;
  }): Promise<DiceBet> {
    const addr = data.walletAddress.toLowerCase();
    const [bet] = await db.insert(diceBets).values({
      walletAddress: addr,
      stake: data.stake,
      target: data.target,
      multiplier: data.multiplier,
      diceResult: data.diceResult,
      payout: data.payout,
      result: data.result,
      serverSeed: data.serverSeed,
      serverSeedHash: data.serverSeedHash,
      clientSeed: data.clientSeed,
      nonce: data.nonce,
    }).returning();
    return bet;
  }

  async getRecentDiceBets(walletAddress: string, limit: number): Promise<DiceBet[]> {
    const addr = walletAddress.toLowerCase();
    return await db.select().from(diceBets)
      .where(eq(diceBets.walletAddress, addr))
      .orderBy(desc(diceBets.createdAt))
      .limit(limit);
  }

  async getAllRecentDiceBets(limit: number): Promise<DiceBet[]> {
    return await db.select().from(diceBets)
      .orderBy(desc(diceBets.createdAt))
      .limit(limit);
  }

  async getPriceBetsForUser(walletAddress: string, limit: number): Promise<PriceBet[]> {
    const addr = walletAddress.toLowerCase();
    return await db.select().from(priceBets)
      .where(eq(priceBets.walletAddress, addr))
      .orderBy(desc(priceBets.placedAt))
      .limit(limit);
  }
}

export const storage = new DatabaseStorage();
