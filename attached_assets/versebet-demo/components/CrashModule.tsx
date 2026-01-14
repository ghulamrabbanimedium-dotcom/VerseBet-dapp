
import React, { useState, useEffect, useRef } from 'react';
import { audio } from '../utils/audio';
import { Zap, Play, RotateCcw, AlertTriangle, Target, History, ArrowUpRight, ArrowDownRight, ShieldCheck, Settings2 } from 'lucide-react';

interface CrashModuleProps {
  balance: number;
  updateBalance: (amount: number) => void;
  addToast: (msg: string, type?: 'success' | 'error') => void;
}

interface BetHistory {
  id: number;
  bet: number;
  target: number;
  result: number;
  status: 'win' | 'loss';
  timestamp: string;
  hash: string;
}

const CrashModule: React.FC<CrashModuleProps> = ({ balance, updateBalance, addToast }) => {
  const [betAmount, setBetAmount] = useState<number>(100);
  const [autoCashoutValue, setAutoCashoutValue] = useState<number>(2.00);
  const [multiplier, setMultiplier] = useState<number>(1.00);
  const [gameState, setGameState] = useState<'idle' | 'running' | 'crashed' | 'cashedOut'>('idle');
  const [cashoutAt, setCashoutAt] = useState<number>(0);
  const [historyRecords, setHistoryRecords] = useState<BetHistory[]>([]);
  const intervalRef = useRef<number | null>(null);
  
  const autoCashoutRef = useRef(autoCashoutValue);
  const betAmountRef = useRef(betAmount);

  useEffect(() => {
    autoCashoutRef.current = autoCashoutValue;
  }, [autoCashoutValue]);

  useEffect(() => {
    betAmountRef.current = betAmount;
  }, [betAmount]);

  const addHistoryEntry = (status: 'win' | 'loss', finalMultiplier: number) => {
    const newEntry: BetHistory = {
      id: Date.now(),
      bet: betAmountRef.current,
      target: autoCashoutRef.current,
      result: finalMultiplier,
      status,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      hash: Math.random().toString(16).substring(2, 10) + "..."
    };
    setHistoryRecords(prev => [newEntry, ...prev].slice(0, 20));
  };

  const cashOut = (currentMultiplier: number) => {
    if (gameState !== 'running' || !intervalRef.current) return;
    
    const profit = betAmount * currentMultiplier;
    audio.playCashOut();
    updateBalance(profit);
    setCashoutAt(currentMultiplier);
    setGameState('cashedOut');
    addHistoryEntry('win', currentMultiplier);
    
    if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
    }
    addToast(`Cashed out at ${currentMultiplier.toFixed(2)}x! +${profit.toLocaleString()} VERSE`, "success");
  };

  const startRound = () => {
    if (balance < betAmount) {
      addToast("Insufficient VERSE balance!", "error");
      return;
    }
    
    audio.playLaunch();
    updateBalance(-betAmount);
    setGameState('running');
    setMultiplier(1.00);
    
    // Higher average crash values for high-volume feel
    const randomCrash = 1.0 + Math.pow(Math.random(), 2.2) * 15;

    let current = 1.00;
    intervalRef.current = window.setInterval(() => {
      current += 0.01 * Math.pow(current, 1.1);
      const fixedCurrent = parseFloat(current.toFixed(2));
      setMultiplier(fixedCurrent);

      if (autoCashoutRef.current > 1.01 && fixedCurrent >= autoCashoutRef.current) {
        cashOut(fixedCurrent);
        return;
      }

      if (current >= randomCrash) {
        setGameState('crashed');
        audio.playCrash();
        addHistoryEntry('loss', fixedCurrent);
        if (intervalRef.current) {
            clearInterval(intervalRef.current);
            intervalRef.current = null;
        }
        addToast(`Crashed at ${current.toFixed(2)}x`, "error");
      }
    }, 60);
  };

  const reset = () => {
    setGameState('idle');
    setMultiplier(1.00);
    audio.playBet();
  };

  const handleQuickBet = (amount: number) => {
    setBetAmount(amount);
    audio.playBet();
  };

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  return (
    <div className="flex flex-col gap-4 md:gap-8 animate-in fade-in zoom-in duration-500 pb-28 md:pb-12">
      <div className="relative h-[300px] md:h-[450px] w-full glass rounded-[2rem] md:rounded-[3rem] overflow-hidden flex flex-col items-center justify-center border-2 border-white/10 shadow-inner">
        <div className="absolute inset-0 bg-[#050505] overflow-hidden">
            <div className={`absolute inset-0 transition-opacity duration-1000 ${gameState === 'running' ? 'opacity-40' : 'opacity-10'}`} style={{ backgroundImage: 'radial-gradient(circle, #fff 1px, transparent 1px)', backgroundSize: '60px 60px' }}></div>
            <div className={`absolute inset-0 bg-gradient-to-t from-cyan-500/20 via-transparent to-transparent transition-all duration-700 ${gameState === 'running' ? 'translate-y-0 opacity-100' : 'translate-y-full opacity-0'}`}></div>
            {gameState === 'crashed' && <div className="absolute inset-0 bg-magenta-500/10 animate-pulse"></div>}
        </div>

        <div className="absolute top-4 md:top-8 left-6 md:left-10 flex flex-col gap-1">
            <span className="text-[7px] md:text-[9px] text-cyan-400 font-bold tracking-[0.4em] uppercase">Network</span>
            <div className="flex items-center gap-1.5 md:gap-2">
                <ShieldCheck size={10} className="text-cyan-500 md:w-3" />
                <span className="font-mono text-[8px] md:text-xs text-white uppercase tracking-tighter">Secure Verse-Node</span>
            </div>
        </div>
        <div className="absolute top-4 md:top-8 right-6 md:right-10 flex flex-col items-end gap-1">
            <span className="text-[7px] md:text-[9px] text-gray-500 font-bold tracking-[0.4em] uppercase">Est. Payout</span>
            <span className="font-orbitron text-xs md:text-sm text-cyan-400 font-black">{(betAmount * multiplier).toLocaleString()} V</span>
        </div>

        <div className="relative z-10 flex flex-col items-center select-none text-center px-4">
            <h2 className={`font-orbitron text-[4rem] md:text-[10rem] font-black transition-all duration-150 leading-none ${
                gameState === 'crashed' ? 'text-magenta-500 drop-shadow-[0_0_30px_#FF00FF]' : 
                gameState === 'cashedOut' ? 'text-yellow-400 drop-shadow-[0_0_30px_#FFD700]' : 'text-cyan-400 drop-shadow-[0_0_30px_#00FFFF]'
            }`}>
                {multiplier.toFixed(2)}<span className="text-xl md:text-4xl ml-1 md:ml-2">x</span>
            </h2>
            
            <div className="mt-2 min-h-[40px] flex flex-col items-center gap-2">
                {gameState === 'running' && autoCashoutValue > 1.01 && (
                  <div className="flex items-center gap-2 px-3 py-1 rounded-lg border border-cyan-500/30 bg-cyan-500/5">
                    <Target size={10} className="text-cyan-400 animate-pulse" />
                    <span className="text-[8px] md:text-[10px] text-cyan-400 font-bold tracking-widest uppercase">Target: {autoCashoutValue.toFixed(2)}x</span>
                  </div>
                )}
                {gameState === 'cashedOut' && (
                    <div className="px-5 md:px-8 py-1.5 md:py-2 glass rounded-full border border-yellow-500/50 bg-yellow-500/10 flex items-center gap-2 animate-bounce">
                         <span className="font-orbitron text-[10px] md:text-sm font-black text-yellow-400 tracking-widest uppercase">Safe Extraction</span>
                    </div>
                )}
            </div>
        </div>

        <div className={`absolute bottom-8 md:bottom-16 transition-all duration-1000 ease-in-out ${
            gameState === 'running' ? 'translate-y-[-60px] md:translate-y-[-120px] scale-110 md:scale-125' : 
            gameState === 'crashed' ? 'translate-y-[-180px] rotate-[120deg] scale-0 opacity-0' : 'translate-y-0 scale-100'
        }`}>
            <div className="w-8 md:w-10 h-20 md:h-24 bg-gradient-to-t from-gray-500 via-white to-white rounded-full relative shadow-2xl border-2 border-white/20">
                <div className="absolute top-4 left-1/2 -translate-x-1/2 w-3 md:w-4 h-4 md:h-5 bg-cyan-400/40 rounded-full"></div>
                {(gameState === 'running' || gameState === 'cashedOut') && (
                    <div className="absolute -bottom-12 md:-bottom-16 left-1/2 -translate-x-1/2 w-6 md:w-8 h-16 md:h-24 bg-gradient-to-t from-transparent via-cyan-500 to-white/90 rounded-full animate-pulse blur-md"></div>
                )}
            </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 px-1">
        <div className="md:col-span-2 glass p-6 md:p-8 rounded-[1.5rem] md:rounded-[2rem] border border-white/10 flex flex-col gap-4">
            <div className="flex flex-col gap-3">
                <div className="flex justify-between items-center">
                    <label className="text-[8px] md:text-[10px] text-gray-500 tracking-[0.4em] font-black uppercase">VERSE WAGER</label>
                    <span className="text-[8px] text-cyan-500 font-bold uppercase tracking-widest">Protocol Strategy v4</span>
                </div>
                <div className="relative flex items-center mb-1">
                    <input 
                        type="number" 
                        value={betAmount} 
                        onChange={(e) => setBetAmount(Number(e.target.value))}
                        disabled={gameState === 'running'}
                        className="w-full bg-black/50 border border-white/10 rounded-xl md:rounded-2xl py-4 md:py-5 px-4 md:px-6 font-orbitron text-lg md:text-xl text-white outline-none focus:border-cyan-400 transition-all disabled:opacity-50"
                    />
                    <div className="absolute right-2 md:right-4 flex gap-1.5">
                        <button 
                          disabled={gameState === 'running'}
                          onClick={() => { setBetAmount(prev => Math.floor(prev / 2)); audio.playBet(); }} 
                          className="text-[9px] font-black bg-white/5 hover:bg-white/10 px-2 md:px-3 py-1.5 rounded-lg border border-white/10 transition-colors uppercase disabled:opacity-30"
                        >
                          1/2
                        </button>
                        <button 
                          disabled={gameState === 'running'}
                          onClick={() => { setBetAmount(prev => prev * 2); audio.playBet(); }} 
                          className="text-[9px] font-black bg-white/5 hover:bg-white/10 px-2 md:px-3 py-1.5 rounded-lg border border-white/10 transition-colors uppercase disabled:opacity-30"
                        >
                          2X
                        </button>
                    </div>
                </div>
                
                <div className="grid grid-cols-3 gap-2">
                    {[500, 1000, 5000].map((amt) => (
                        <button
                            key={amt}
                            disabled={gameState === 'running'}
                            onClick={() => handleQuickBet(amt)}
                            className="py-2.5 rounded-lg bg-white/5 border border-white/5 hover:bg-cyan-500/10 hover:border-cyan-500/30 transition-all font-orbitron font-bold text-[10px] text-gray-400 hover:text-cyan-400 disabled:opacity-20 uppercase"
                        >
                            {amt >= 1000 ? (amt/1000)+'K' : amt} <span className="opacity-60 text-[8px]">V</span>
                        </button>
                    ))}
                </div>
            </div>
        </div>

        <div className="glass p-6 md:p-8 rounded-[1.5rem] md:rounded-[2rem] border border-white/10 flex flex-col gap-3">
            <div className="flex justify-between items-center">
                <label className="text-[8px] md:text-[10px] text-gray-500 tracking-[0.4em] font-black uppercase">Auto Exit (x)</label>
                <Settings2 size={12} className="text-gray-600 hover:text-white cursor-pointer" />
            </div>
            <input 
                type="number" 
                step="0.1"
                min="1.01"
                value={autoCashoutValue}
                onChange={(e) => setAutoCashoutValue(Number(e.target.value))}
                disabled={gameState === 'running'}
                className="w-full bg-black/50 border border-white/10 rounded-xl md:rounded-2xl py-4 md:py-5 px-4 md:px-6 font-orbitron text-lg md:text-xl text-white outline-none focus:border-cyan-400 transition-all disabled:opacity-50"
            />
            <div className="mt-1 pt-1 flex flex-col gap-1.5">
                <div className="flex justify-between">
                    <span className="text-[8px] text-gray-600 font-bold uppercase tracking-widest">Warp Mode</span>
                    <span className="text-[8px] text-cyan-400 font-bold uppercase tracking-widest cursor-pointer hover:underline" onClick={() => setAutoCashoutValue(1.2)}>Set 1.2x</span>
                </div>
                <div className="flex justify-between">
                    <span className="text-[8px] text-gray-600 font-bold uppercase tracking-widest">Moonshot</span>
                    <span className="text-[8px] text-magenta-500 font-bold uppercase tracking-widest cursor-pointer hover:underline" onClick={() => setAutoCashoutValue(5.0)}>Set 5x</span>
                </div>
            </div>
        </div>

        <div className="flex flex-col justify-center mt-2 md:mt-0">
            {gameState === 'idle' || gameState === 'crashed' || gameState === 'cashedOut' ? (
                <button 
                    onClick={gameState === 'idle' ? startRound : reset}
                    className="w-full h-16 md:h-full bg-cyan-500 text-[#050505] font-orbitron font-black text-lg md:text-2xl rounded-xl md:rounded-[2rem] hover:bg-cyan-400 shadow-[0_0_30px_rgba(0,255,255,0.3)] transition-all active:scale-95 flex items-center justify-center gap-3 uppercase tracking-tighter"
                >
                    {gameState === 'idle' ? <><Play size={20} fill="currentColor" /> Initialize</> : <><RotateCcw size={20} /> Reboot</>}
                </button>
            ) : (
                <button 
                    onClick={() => cashOut(multiplier)}
                    className="w-full h-16 md:h-full bg-yellow-400 text-[#050505] font-orbitron font-black text-lg md:text-2xl rounded-xl md:rounded-[2rem] hover:bg-yellow-300 shadow-[0_0_30px_rgba(255,215,0,0.3)] transition-all active:scale-95 flex items-center justify-center gap-3 uppercase tracking-tighter"
                >
                    <Zap size={20} fill="currentColor" /> Extract
                </button>
            )}
        </div>
      </div>
      
      {/* History Feed */}
      <div className="glass p-5 md:p-8 rounded-[1.5rem] md:rounded-[2rem] border border-white/10 flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-white/5 pb-3">
            <div className="flex items-center gap-2 md:gap-3">
                <History className="text-gray-500" size={16} />
                <h3 className="font-orbitron font-black text-[9px] md:text-xs tracking-[0.4em] uppercase text-gray-400">Node History Logs</h3>
            </div>
            <span className="text-[8px] font-mono text-gray-600 uppercase tracking-widest">{historyRecords.length} EVENTS</span>
        </div>

        <div className="flex flex-col gap-2 max-h-[300px] overflow-y-auto pr-1 custom-scrollbar">
            {historyRecords.map((record) => (
                <div key={record.id} className="group glass bg-white/5 border border-white/5 rounded-xl p-3 md:p-4 flex items-center justify-between hover:border-white/20 transition-all">
                    <div className="flex items-center gap-4">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center border ${
                            record.status === 'win' ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-400' : 'border-magenta-500/30 bg-magenta-500/10 text-magenta-500'
                        }`}>
                            {record.status === 'win' ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                        </div>
                        <div className="flex flex-col">
                            <span className="text-[7px] text-gray-500 font-bold uppercase tracking-widest">Wagered</span>
                            <span className="font-orbitron text-xs md:text-sm font-black text-white">{record.bet.toLocaleString()} V</span>
                        </div>
                    </div>
                    <div className="flex items-center gap-6">
                        <div className="flex flex-col items-end">
                            <span className="text-[7px] text-gray-500 font-bold uppercase tracking-widest">Point</span>
                            <span className={`font-orbitron text-sm md:text-lg font-black ${
                                record.status === 'win' ? 'text-cyan-400' : 'text-magenta-500'
                            }`}>
                                {record.result.toFixed(2)}x
                            </span>
                        </div>
                    </div>
                </div>
            ))}
            {historyRecords.length === 0 && <div className="py-8 text-center text-[10px] text-gray-600 font-orbitron tracking-widest uppercase opacity-40 italic">Awaiting telemetry data...</div>}
        </div>
      </div>
    </div>
  );
};

export default CrashModule;
