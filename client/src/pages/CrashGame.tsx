import { useEffect, useState, useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Rocket, TrendingUp, History, ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface CrashState {
  multiplier: number;
  status: "waiting" | "playing" | "crashed";
  countdown: number;
  bets: Array<{ address: string; amount: string; targetMultiplier: number; cashedOut?: boolean; cashOutMultiplier?: number }>;
  history: Array<{ multiplier: number; timestamp: string }>;
  gameHash?: string;
  serverSeedHash?: string;
}

interface CrashHistoryEntry {
  id: number;
  multiplier: string;
  timestamp: string;
  serverSeed?: string;
  serverSeedHash?: string;
  clientSeed?: string;
  nonce?: string;
  gameHash?: string;
}

// Simple hook to get wallet address - NORMALIZED to lowerCase
function useWalletAddress() {
  const [address, setAddress] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  
  useEffect(() => {
    const checkConnection = async () => {
      if (typeof window !== 'undefined' && (window as any).ethereum) {
        const accounts = await (window as any).ethereum.request({ method: 'eth_accounts' });
        if (accounts.length > 0) {
          setAddress(accounts[0].toLowerCase());
          setIsConnected(true);
        }
        
        (window as any).ethereum.on('accountsChanged', (accounts: string[]) => {
          if (accounts.length > 0) {
            setAddress(accounts[0].toLowerCase());
            setIsConnected(true);
          } else {
            setAddress(null);
            setIsConnected(false);
          }
        });
      }
    };
    checkConnection();
  }, []);
  
  return { address, isConnected };
}

export default function CrashGame() {
  const { address, isConnected } = useWalletAddress();
  const { toast } = useToast();
  const [socket, setSocket] = useState<WebSocket | null>(null);
  
  // FIX: Anti-Double-Click Lock
  const [isProcessing, setIsProcessing] = useState(false);

  const [gameState, setGameState] = useState<CrashState>({
    multiplier: 1.0,
    status: "waiting",
    countdown: 5,
    bets: [],
    history: [],
  });
  const [betAmount, setBetAmount] = useState("100");
  const [autoCashout, setAutoCashout] = useState("2.00");
  const [myBet, setMyBet] = useState<{ amount: string; targetMultiplier: number } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [fullHistory, setFullHistory] = useState<CrashHistoryEntry[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  useEffect(() => {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);

    ws.onopen = () => console.log("Connected to crash game");

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        const userAddr = address?.toLowerCase();
        
        if (data.type === "crash_state") {
          setGameState(data.state);
        } else if (data.type === "crash_tick") {
          setGameState((prev) => ({
            ...prev,
            multiplier: data.multiplier,
            status: "playing",
          }));
        } else if (data.type === "crash_countdown") {
          setGameState((prev) => ({
            ...prev,
            countdown: data.countdown,
            status: "waiting",
            multiplier: 1.0,
          }));
          // Unlock processing when new round starts
          setIsProcessing(false);
        } else if (data.type === "crash_start") {
          setGameState((prev) => ({
            ...prev,
            status: "playing",
            multiplier: 1.0,
            bets: data.bets || prev.bets,
          }));
        } else if (data.type === "crash_crashed") {
          setGameState((prev) => ({
            ...prev,
            status: "crashed",
            multiplier: data.multiplier,
            history: [{ multiplier: data.multiplier, timestamp: new Date().toISOString() }, ...prev.history].slice(0, 20),
          }));
          setMyBet(null);
          setIsProcessing(false);
          fetchFullHistory();
        } else if (data.type === "crash_cashout") {
          // FIX: Only show winner toast if it's THIS user
          if (data.address?.toLowerCase() === userAddr) {
            setMyBet(null);
            setIsProcessing(false);
            toast({
              title: "Cashed out!",
              description: `Won ${parseFloat(data.payout).toFixed(2)} VERSE at ${data.multiplier}x`,
            });
          }
        } else if (data.type === "bet_placed") {
          setGameState((prev) => ({
            ...prev,
            bets: [...prev.bets, data.bet],
          }));
        }
      } catch (e) {
        console.error("WS parse error:", e);
      }
    };

    ws.onerror = (e) => console.error("WS error:", e);
    ws.onclose = () => console.log("WS closed");

    setSocket(ws);
    return () => ws.close();
  }, [address, toast]);

  const fetchFullHistory = useCallback(async () => {
    setIsLoadingHistory(true);
    try {
      const res = await fetch("/api/crash/history");
      const data = await res.json();
      setFullHistory(data.slice(0, 50));
    } catch (e) {
      console.error("Failed to fetch history:", e);
    } finally {
      setIsLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    fetchFullHistory();
  }, [fetchFullHistory]);

  const placeBet = async () => {
    if (!isConnected || !address || isProcessing) return;
    if (gameState.status !== "waiting") {
      toast({ title: "Wait for next round", variant: "destructive" });
      return;
    }

    setIsProcessing(true);
    try {
      const res = await fetch("/api/bet", { // Fixed to main bet route
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          walletAddress: address.toLowerCase(),
          amount: betAmount,
          game: "crash",
          params: { autoCashout: parseFloat(autoCashout) }
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to place bet");

      setMyBet({ amount: betAmount, targetMultiplier: parseFloat(autoCashout) });
      toast({ title: "Bet placed!", description: `${betAmount} VERSE at ${autoCashout}x` });
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
      setIsProcessing(false);
    }
  };

  const cashout = async () => {
    if (!address || !myBet || isProcessing) return;

    setIsProcessing(true); // LOCK button instantly
    try {
      const res = await fetch("/api/crash/cashout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ walletAddress: address.toLowerCase() }),
      });

      const data = await res.json();
      if (!res.ok) {
        // If already cashed out by server (auto-cashout), ignore error
        if (data.error?.includes("already") || data.error?.includes("not found")) {
           return; 
        }
        throw new Error(data.error || "Failed to cashout");
      }
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
      setIsProcessing(false);
    }
  };

  const recentHistory = gameState.history.slice(0, 10);

  return (
    <div className="space-y-6">
      {/* 1. Recent History Badges */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        {recentHistory.map((h, i) => (
          <span
            key={i}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
              h.multiplier >= 2 ? "bg-green-500/20 text-green-400 border border-green-500/30" : 
              h.multiplier >= 1.5 ? "bg-yellow-500/20 text-yellow-400 border border-yellow-500/30" : 
              "bg-red-500/20 text-red-400 border border-red-500/30"
            }`}
          >
            {h.multiplier.toFixed(2)}x
          </span>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 2. Main Game Display */}
        <div className="lg:col-span-2">
          <Card className="glass-card p-6 relative overflow-hidden min-h-[400px] flex flex-col items-center justify-center border-white/10">
            <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-purple-500/5" />
            
            {gameState.status === "waiting" ? (
              <div className="text-center z-10">
                <p className="text-muted-foreground mb-2 uppercase tracking-widest text-xs font-bold">Next round in</p>
                <div className="text-6xl md:text-8xl font-display font-bold text-primary animate-pulse">
                  {gameState.countdown}s
                </div>
                <p className="text-sm text-muted-foreground mt-4">Place your bets now!</p>
              </div>
            ) : gameState.status === "crashed" ? (
              <div className="text-center z-10">
                <p className="text-red-400 mb-2 font-bold uppercase tracking-widest">CRASHED AT</p>
                <div className="text-6xl md:text-8xl font-display font-bold text-red-500">
                  {gameState.multiplier.toFixed(2)}x
                </div>
              </div>
            ) : (
              <div className="text-center z-10">
                <div className="mb-4">
                  <Rocket className="w-16 h-16 text-primary animate-bounce mx-auto" />
                </div>
                <div className="text-6xl md:text-8xl font-display font-bold neon-text">
                  {gameState.multiplier.toFixed(2)}x
                </div>
                <p className="text-xs text-muted-foreground mt-4 uppercase font-medium">Flying high...</p>
              </div>
            )}
          </Card>
        </div>

        {/* 3. Betting Controls */}
        <div className="space-y-4">
          <Card className="glass-card p-5 border-white/10">
            <h3 className="font-display font-bold text-lg mb-4 flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-primary" />
              Place Bet
            </h3>
            
            <div className="space-y-4">
              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block uppercase font-bold">Bet Amount (VERSE)</label>
                <Input
                  type="number"
                  value={betAmount}
                  onChange={(e) => setBetAmount(e.target.value)}
                  className="bg-white/5 border-white/10 h-12"
                />
                <div className="grid grid-cols-4 gap-2 mt-2">
                  {["100", "500", "1000", "5000"].map((val) => (
                    <Button
                      key={val}
                      variant="outline"
                      size="sm"
                      onClick={() => setBetAmount(val)}
                      className="text-[10px] bg-white/5 border-white/10 hover:bg-white/10"
                    >
                      {val}
                    </Button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs text-muted-foreground mb-1.5 block uppercase font-bold">Auto Cashout (x)</label>
                <Input
                  type="number"
                  value={autoCashout}
                  onChange={(e) => setAutoCashout(e.target.value)}
                  className="bg-white/5 border-white/10 h-12"
                  step="0.1"
                />
                <div className="grid grid-cols-4 gap-2 mt-2">
                  {["1.5", "2", "3", "5"].map((val) => (
                    <Button
                      key={val}
                      variant="outline"
                      size="sm"
                      onClick={() => setAutoCashout(val)}
                      className="text-[10px] bg-white/5 border-white/10 hover:bg-white/10"
                    >
                      {val}x
                    </Button>
                  ))}
                </div>
              </div>

              {myBet && gameState.status === "playing" ? (
                <Button
                  className="w-full bg-green-500 hover:bg-green-600 text-white font-display font-bold text-lg h-16 shadow-lg shadow-green-500/20"
                  onClick={cashout}
                  disabled={isProcessing}
                >
                  {isProcessing ? <Loader2 className="animate-spin" /> : `CASHOUT @ ${gameState.multiplier.toFixed(2)}x`}
                </Button>
              ) : (
                <Button
                  className="w-full bg-primary hover:opacity-90 text-white font-display font-bold text-lg h-16 shadow-lg shadow-primary/20"
                  onClick={placeBet}
                  disabled={!isConnected || gameState.status !== "waiting" || !!myBet || isProcessing}
                >
                  {isProcessing ? <Loader2 className="animate-spin" /> : 
                   !isConnected ? "CONNECT WALLET" : 
                   myBet ? "BET PLACED" : 
                   gameState.status !== "waiting" ? "WAITING..." : "PLACE BET"}
                </Button>
              )}
            </div>
          </Card>

          {/* Stats Card */}
          <Card className="glass-card p-4 border-white/10">
            <div className="flex items-center justify-between text-sm mb-2">
              <span className="text-muted-foreground">Active Players</span>
              <span className="font-bold">{gameState.bets.length}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Total Stake</span>
              <span className="font-bold text-primary">
                {gameState.bets.reduce((sum, b) => sum + parseFloat(b.amount), 0).toFixed(0)} VERSE
              </span>
            </div>
          </Card>
        </div>
      </div>

      {/* 4. Full History Collapsible Section */}
      <Collapsible open={historyOpen} onOpenChange={setHistoryOpen}>
        <Card className="glass-card overflow-hidden border-white/10">
          <CollapsibleTrigger asChild>
            <button className="w-full p-4 flex items-center justify-between hover:bg-white/5 transition-colors">
              <div className="flex items-center gap-3">
                <History className="w-5 h-5 text-primary" />
                <span className="font-display font-bold uppercase tracking-wider text-sm">Last 50 Rounds</span>
              </div>
              {historyOpen ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
            </button>
          </CollapsibleTrigger>
          
          <CollapsibleContent>
            <div className="border-t border-white/10 p-4 bg-black/20">
              {isLoadingHistory ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="w-8 h-8 animate-spin text-primary" />
                </div>
              ) : fullHistory.length === 0 ? (
                <p className="text-center text-muted-foreground py-12">No history records yet.</p>
              ) : (
                <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10 gap-2">
                  {fullHistory.map((entry, i) => {
                    const mult = parseFloat(entry.multiplier);
                    return (
                      <div
                        key={entry.id || i}
                        className={`text-center p-3 rounded-lg border transition-all ${
                          mult >= 2 ? "bg-green-500/10 border-green-500/20 text-green-400" : 
                          mult >= 1.5 ? "bg-yellow-500/10 border-yellow-500/20 text-yellow-400" : 
                          "bg-red-500/10 border-red-500/20 text-red-400"
                        }`}
                      >
                        <div className="text-[10px] text-white/40 mb-1">#{entry.id}</div>
                        <span className="font-display font-bold text-sm">{mult.toFixed(2)}x</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </CollapsibleContent>
        </Card>
      </Collapsible>
    </div>
  );
}
