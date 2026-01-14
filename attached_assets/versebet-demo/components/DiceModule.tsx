
import React, { useState, useMemo } from 'react';
import { audio } from '../utils/audio';
import { ShieldCheck, BarChart3 } from 'lucide-react';

interface DiceModuleProps {
  balance: number;
  updateBalance: (amount: number) => void;
  addToast: (msg: string, type?: 'success' | 'error') => void;
}

const DiceModule: React.FC<DiceModuleProps> = ({ balance, updateBalance, addToast }) => {
  const [betAmount, setBetAmount] = useState<number>(1000);
  const [target, setTarget] = useState<number>(50);
  const [mode, setMode] = useState<'under' | 'over'>('under');
  const [rolling, setRolling] = useState(false);
  const [lastResult, setLastResult] = useState<number | null>(null);
  const [history, setHistory] = useState<{val: number, won: boolean}[]>([]);

  const multiplier = useMemo(() => {
    const probability = mode === 'under' ? target : 100 - target;
    if (probability <= 0) return 0;
    return parseFloat(((98 / probability)).toFixed(4));
  }, [target, mode]);

  const winChance = mode === 'under' ? target : 100 - target;

  const rollDice = () => {
    if (balance < betAmount) {
      addToast("Insufficient VERSE!", "error");
      return;
    }
    
    setRolling(true);
    updateBalance(-betAmount);
    audio.playBet();

    const rollInterval = setInterval(() => {
      audio.playDice();
    }, 150);

    setTimeout(() => {
      clearInterval(rollInterval);
      const result = Math.floor(Math.random() * 100) + 1;
      const won = mode === 'under' ? result < target : result > target;
      
      setLastResult(result);
      setHistory(prev => [{val: result, won}, ...prev].slice(0, 10));
      
      if (won) {
        const winAmount = betAmount * multiplier;
        updateBalance(winAmount);
        addToast(`Success! Rolled ${result}. +${winAmount.toLocaleString()} VERSE`, "success");
      } else {
        addToast(`Bust! Rolled ${result}.`, "error");
      }
      
      setRolling(false);
    }, 1200);
  };

  const handleQuickBet = (percent: number) => {
    setBetAmount(Math.floor(balance * percent));
    audio.playBet();
  };

  return (
    <div className="flex flex-col gap-6 animate-in slide-in-from-right-4 duration-500 pb-28 md:pb-8">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass p-8 md:p-12 rounded-[2rem] md:rounded-3xl flex flex-col items-center justify-center min-h-[300px] md:min-h-[400px] border-2 border-white/5 relative overflow-hidden shadow-2xl">
            <div className="absolute top-6 left-6 flex items-center gap-2 opacity-40">
                <ShieldCheck size={14} className="text-cyan-400" />
                <span className="text-[9px] font-mono tracking-widest text-white uppercase">Provably Fair v2.1</span>
            </div>

            <div className={`w-24 h-24 md:w-32 md:h-32 relative transition-all duration-300 ${rolling ? 'animate-bounce scale-110' : ''}`}>
                <div className={`absolute inset-0 bg-gradient-to-br from-gray-900 to-black rounded-[2rem] border-2 shadow-2xl flex items-center justify-center transition-colors ${
                    lastResult === null ? 'border-white/10' : 
                    ((mode === 'under' && lastResult < target) || (mode === 'over' && lastResult > target)) ? 'border-cyan-400 shadow-[0_0_40px_rgba(0,255,255,0.3)]' : 'border-magenta-500 shadow-[0_0_40px_rgba(255,0,255,0.3)]'
                }`}>
                    <span className="font-orbitron text-4xl md:text-5xl font-black text-white">{lastResult || '--'}</span>
                </div>
            </div>
            
            <div className="mt-12 w-full max-w-sm px-4">
                <div className="flex justify-between text-[10px] text-gray-500 font-bold mb-4 tracking-[0.3em] uppercase">
                    <span className={mode === 'under' ? 'text-cyan-400' : ''}>01</span>
                    <span className="text-white bg-white/5 px-4 py-1.5 rounded-full font-orbitron border border-white/10">THRES: {target}</span>
                    <span className={mode === 'over' ? 'text-magenta-500' : ''}>100</span>
                </div>
                <div className="relative h-4 md:h-6 bg-black/60 rounded-full border border-white/5 p-1.5 flex items-center shadow-inner">
                    <div 
                        className={`absolute h-2 md:h-3 rounded-full transition-all duration-300 ${mode === 'under' ? 'bg-cyan-500 shadow-[0_0_15px_#00FFFF]' : 'bg-magenta-500 shadow-[0_0_15px_#FF00FF]'}`}
                        style={{ 
                            left: mode === 'under' ? '6px' : `${target}%`, 
                            width: mode === 'under' ? `calc(${target}% - 6px)` : `calc(${100 - target}% - 6px)` 
                        }}
                    ></div>
                    <input 
                        type="range" min="2" max="98" value={target}
                        onChange={(e) => { setTarget(parseInt(e.target.value)); audio.playDice(); }}
                        className="absolute inset-0 w-full opacity-0 cursor-pointer z-10"
                    />
                </div>
            </div>
        </div>

        <div className="glass p-6 md:p-8 rounded-[1.5rem] md:rounded-3xl flex flex-col gap-6 border border-white/5">
            <div className="flex bg-black/40 p-1.5 rounded-2xl border border-white/5 shadow-inner">
                <button 
                    onClick={() => { setMode('under'); audio.playBet(); }}
                    className={`flex-1 py-3 font-orbitron font-black tracking-widest text-[9px] md:text-[10px] rounded-xl transition-all ${mode === 'under' ? 'bg-cyan-500 text-black shadow-[0_0_20px_rgba(0,255,255,0.3)]' : 'text-gray-500 hover:text-gray-300'}`}
                >
                    ROLL UNDER
                </button>
                <button 
                    onClick={() => { setMode('over'); audio.playBet(); }}
                    className={`flex-1 py-3 font-orbitron font-black tracking-widest text-[9px] md:text-[10px] rounded-xl transition-all ${mode === 'over' ? 'bg-magenta-500 text-black shadow-[0_0_20px_rgba(255,0,255,0.3)]' : 'text-gray-500 hover:text-gray-300'}`}
                >
                    ROLL OVER
                </button>
            </div>

            <div className="flex flex-col gap-3">
                <div className="flex justify-between items-center">
                    <label className="text-[10px] text-gray-500 tracking-[0.3em] font-black uppercase">VERSE WAGER</label>
                    <div className="flex gap-2">
                        <button onClick={() => handleQuickBet(0.1)} className="text-[8px] bg-white/5 px-2 py-1 rounded-md text-gray-400 hover:text-white uppercase font-bold">10%</button>
                        <button onClick={() => handleQuickBet(0.5)} className="text-[8px] bg-white/5 px-2 py-1 rounded-md text-gray-400 hover:text-white uppercase font-bold">50%</button>
                        <button onClick={() => setBetAmount(balance)} className="text-[8px] bg-white/5 px-2 py-1 rounded-md text-cyan-400 hover:text-cyan-300 uppercase font-bold">MAX</button>
                    </div>
                </div>
                <div className="relative">
                    <input 
                        type="number" value={betAmount} 
                        onChange={(e) => setBetAmount(Number(e.target.value))}
                        className="w-full bg-black/60 border border-white/10 rounded-xl md:rounded-2xl py-4 md:py-5 px-5 md:px-6 font-orbitron text-lg md:text-xl text-white outline-none focus:border-cyan-400 transition-all"
                    />
                    <div className="absolute right-4 top-1/2 -translate-y-1/2 flex gap-1.5 md:gap-2">
                        <button onClick={() => setBetAmount(prev => Math.floor(prev * 2))} className="px-2 md:px-3 py-1.5 bg-white/5 rounded-lg hover:bg-white/10 text-[10px] font-black uppercase">2x</button>
                        <button onClick={() => setBetAmount(prev => Math.floor(prev / 2))} className="px-2 md:px-3 py-1.5 bg-white/5 rounded-lg hover:bg-white/10 text-[10px] font-black uppercase">1/2</button>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-3 gap-2 md:gap-4">
                <div className="bg-black/40 p-3 md:p-4 rounded-xl md:rounded-2xl border border-white/5 flex flex-col items-center">
                    <span className="text-[7px] md:text-[8px] text-gray-500 tracking-widest font-black mb-1 uppercase text-center">Multiplier</span>
                    <span className="font-orbitron font-black text-white text-base md:text-lg">{multiplier}x</span>
                </div>
                <div className="bg-black/40 p-3 md:p-4 rounded-xl md:rounded-2xl border border-white/5 flex flex-col items-center">
                    <span className="text-[7px] md:text-[8px] text-gray-500 tracking-widest font-black mb-1 uppercase text-center">Success %</span>
                    <span className="font-orbitron font-black text-cyan-400 text-base md:text-lg">{winChance}%</span>
                </div>
                <div className="bg-black/40 p-3 md:p-4 rounded-xl md:rounded-2xl border border-white/5 flex flex-col items-center">
                    <span className="text-[7px] md:text-[8px] text-gray-500 tracking-widest font-black mb-1 uppercase text-center">Max Payout</span>
                    <span className="font-orbitron font-black text-magenta-500 text-sm md:text-lg">{(betAmount * multiplier).toLocaleString(undefined, {maximumFractionDigits: 0})}</span>
                </div>
            </div>

            <button 
                onClick={rollDice}
                disabled={rolling}
                className={`w-full py-5 md:py-6 rounded-xl md:rounded-[2rem] font-orbitron font-black text-xl md:text-2xl tracking-widest transition-all uppercase ${
                    rolling ? 'bg-gray-800 text-gray-600' : 'bg-cyan-500 text-[#050505] hover:shadow-[0_0_50px_rgba(0,255,255,0.4)] active:scale-95'
                }`}
            >
                {rolling ? 'Sequencing...' : 'Roll Dice'}
            </button>
        </div>
      </div>

      <div className="glass p-5 rounded-2xl flex flex-col md:flex-row items-center gap-4 md:gap-6 border border-white/5">
        <div className="flex items-center gap-2 md:gap-3 shrink-0">
            <BarChart3 className="text-gray-500" size={16} />
            <span className="text-[9px] text-gray-500 font-black tracking-[0.3em] uppercase">Roll History Log</span>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-2 w-full custom-scrollbar">
            {history.map((h, i) => (
                <div key={i} className={`h-10 w-10 md:h-12 md:w-12 rounded-lg md:rounded-xl flex-shrink-0 flex items-center justify-center font-orbitron font-black text-xs border-2 transition-all ${
                    h.won ? 'border-cyan-500 text-cyan-400 bg-cyan-500/10' : 'border-magenta-500 text-magenta-500 bg-magenta-500/10'
                }`}>
                    {h.val}
                </div>
            ))}
            {history.length === 0 && <span className="text-gray-600 italic text-[10px] py-2 uppercase tracking-widest opacity-40">No roll data detected...</span>}
        </div>
      </div>
    </div>
  );
};

export default DiceModule;
