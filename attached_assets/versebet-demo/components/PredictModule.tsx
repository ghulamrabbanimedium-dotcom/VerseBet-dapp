
import React, { useState, useEffect } from 'react';
import { TrendingUp, TrendingDown, Activity, Info, Users, Zap } from 'lucide-react';

interface PredictModuleProps {
  balance: number;
  updateBalance: (amount: number) => void;
  addToast: (msg: string, type?: 'success' | 'error') => void;
}

const PredictModule: React.FC<PredictModuleProps> = ({ balance, updateBalance, addToast }) => {
  const [price, setPrice] = useState(64520.12);
  const [betPlaced, setBetPlaced] = useState<'up' | 'down' | null>(null);
  const [roundCountdown, setRoundCountdown] = useState(10);
  const [sentiment, setSentiment] = useState({ bull: 58, bear: 42 });
  const [volatility, setVolatility] = useState('Medium');

  useEffect(() => {
    const interval = setInterval(() => {
      setPrice(prev => {
        const delta = (Math.random() - 0.5) * 100;
        return parseFloat((prev + delta).toFixed(2));
      });
      // Randomly shift sentiment
      setSentiment(prev => {
        const shift = Math.floor(Math.random() * 3) - 1;
        const newBull = Math.min(Math.max(prev.bull + shift, 20), 80);
        return { bull: newBull, bear: 100 - newBull };
      });
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (betPlaced) {
      const timer = setInterval(() => {
        setRoundCountdown(prev => {
          if (prev <= 1) {
            clearInterval(timer);
            resolveBet();
            return 10;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [betPlaced]);

  const placePrediction = (dir: 'up' | 'down') => {
    const cost = 0.05;
    if (balance < cost) {
      addToast("Insufficient balance!", "error");
      return;
    }
    updateBalance(-cost);
    setBetPlaced(dir);
    addToast(`Prediction placed: BTC will go ${dir.toUpperCase()}`, "success");
  };

  const resolveBet = () => {
    const won = Math.random() > 0.45; // Simulated 55% win chance for demo
    
    if (won) {
      const reward = 0.05 * 1.95;
      updateBalance(reward);
      addToast(`Protocol Success! BTC moved as predicted. +${reward.toFixed(4)} ETH`, "success");
    } else {
      addToast(`Protocol Failure. Market moved against your position.`, "error");
    }
    setBetPlaced(null);
  };

  return (
    <div className="flex flex-col gap-6 animate-in slide-in-from-top-4 duration-500 pb-20 md:pb-8">
      <div className="glass p-6 md:p-8 rounded-[2rem] md:rounded-3xl flex flex-col gap-6 border border-white/5 shadow-2xl overflow-hidden relative">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-cyan-500 via-transparent to-magenta-500 opacity-30"></div>
        
        <div className="flex flex-col md:flex-row items-center justify-between gap-6 px-2">
            <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-orange-600 to-yellow-400 flex items-center justify-center shadow-[0_0_20px_rgba(249,115,22,0.3)]">
                    <span className="font-black text-2xl text-white select-none">₿</span>
                </div>
                <div>
                    <div className="flex items-center gap-2 mb-1">
                        <h2 className="text-xs font-black tracking-[0.3em] text-gray-500 uppercase">BTC / USDT</h2>
                        <span className="px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-400 text-[8px] font-bold border border-cyan-500/20 uppercase">Live Index</span>
                    </div>
                    <div className="flex items-center gap-3">
                        <span className="font-orbitron text-3xl md:text-4xl font-black text-white tracking-tighter">
                            ${price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                        <div className="flex flex-col">
                            <span className="text-[10px] text-cyan-400 font-bold font-mono">+0.24%</span>
                            <div className="w-16 h-1 bg-white/5 rounded-full overflow-hidden">
                                <div className="w-3/4 h-full bg-cyan-500 animate-pulse"></div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            
            <div className="grid grid-cols-2 gap-8 w-full md:w-auto">
                <div className="flex flex-col">
                    <span className="text-[10px] text-gray-500 tracking-widest font-black uppercase mb-1">Volatility</span>
                    <div className="flex items-center gap-2">
                        <Activity size={14} className="text-magenta-500" />
                        <span className="font-orbitron text-sm text-gray-200 font-black uppercase">{volatility}</span>
                    </div>
                </div>
                <div className="flex flex-col items-end">
                    <span className="text-[10px] text-gray-500 tracking-widest font-black uppercase mb-1">RSI Index</span>
                    <div className="flex items-center gap-2">
                        <span className="font-orbitron text-sm text-cyan-400 font-black">64.2</span>
                        <div className="w-3 h-3 rounded-full bg-cyan-500 shadow-[0_0_8px_#00FFFF]"></div>
                    </div>
                </div>
            </div>
        </div>

        <div className="h-48 md:h-64 w-full bg-black/60 rounded-2xl relative flex items-end gap-1 p-6 overflow-hidden border border-white/5 shadow-inner">
            <div className="absolute inset-0 opacity-5" style={{ backgroundImage: 'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)', backgroundSize: '40px 40px' }}></div>
            {Array.from({ length: 50 }).map((_, i) => {
                const h = 30 + Math.random() * 60;
                const isUp = Math.random() > 0.45;
                return (
                    <div key={i} className="flex-1 flex flex-col items-center justify-center group relative h-full">
                        <div className={`w-full rounded-sm transition-all duration-300 group-hover:opacity-100 opacity-40 ${isUp ? 'bg-cyan-500 shadow-[0_0_8px_rgba(0,255,255,0.3)]' : 'bg-magenta-500 shadow-[0_0_8px_rgba(255,0,255,0.3)]'}`} style={{ height: `${h}%` }}></div>
                    </div>
                );
            })}
            <div className="absolute top-6 left-6 flex items-center gap-2 glass px-3 py-1.5 rounded-lg border border-white/10 backdrop-blur-md">
                <Users size={14} className="text-gray-400" />
                <span className="text-[10px] font-black tracking-widest text-gray-400 uppercase">1,402 Active Traders</span>
            </div>
        </div>
        
        <div className="flex flex-col gap-2">
            <div className="flex justify-between text-[9px] font-black tracking-[0.2em] text-gray-500 uppercase">
                <span>Sentiment: Bullish {sentiment.bull}%</span>
                <span>Bearish {sentiment.bear}%</span>
            </div>
            <div className="h-2 w-full bg-black/40 rounded-full overflow-hidden flex border border-white/5">
                <div className="h-full bg-cyan-500 transition-all duration-1000" style={{ width: `${sentiment.bull}%` }}></div>
                <div className="h-full bg-magenta-500 transition-all duration-1000" style={{ width: `${sentiment.bear}%` }}></div>
            </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
        <button 
            disabled={!!betPlaced}
            onClick={() => placePrediction('up')}
            className={`group relative overflow-hidden h-32 md:h-40 rounded-[2rem] transition-all flex flex-col items-center justify-center gap-2 ${
                betPlaced === 'up' ? 'border-4 border-cyan-400 bg-cyan-500/20 shadow-[0_0_40px_rgba(0,255,255,0.2)]' : 
                betPlaced ? 'opacity-30 grayscale' : 'glass border border-white/10 hover:border-cyan-500/50 hover:bg-cyan-500/5'
            }`}
        >
            <TrendingUp size={40} className={`transition-all ${betPlaced === 'up' ? 'text-cyan-400 scale-125' : 'text-cyan-500/40 group-hover:text-cyan-400'}`} />
            <span className="font-orbitron font-black text-xl md:text-2xl tracking-[0.2em] text-cyan-400 uppercase italic">Position Up</span>
            <div className="flex items-center gap-2 text-[10px] text-gray-500 font-black uppercase tracking-widest">
                <span>Payout: 1.95X</span>
                <span className="w-1 h-1 rounded-full bg-gray-700"></span>
                <span className="text-cyan-500/60 italic">Market Favorite</span>
            </div>
        </button>

        <button 
            disabled={!!betPlaced}
            onClick={() => placePrediction('down')}
            className={`group relative overflow-hidden h-32 md:h-40 rounded-[2rem] transition-all flex flex-col items-center justify-center gap-2 ${
                betPlaced === 'down' ? 'border-4 border-magenta-500 bg-magenta-500/20 shadow-[0_0_40px_rgba(255,0,255,0.2)]' : 
                betPlaced ? 'opacity-30 grayscale' : 'glass border border-white/10 hover:border-magenta-500/50 hover:bg-magenta-500/5'
            }`}
        >
            <TrendingDown size={40} className={`transition-all ${betPlaced === 'down' ? 'text-magenta-500 scale-125' : 'text-magenta-500/40 group-hover:text-magenta-500'}`} />
            <span className="font-orbitron font-black text-xl md:text-2xl tracking-[0.2em] text-magenta-500 uppercase italic">Position Down</span>
            <div className="flex items-center gap-2 text-[10px] text-gray-500 font-black uppercase tracking-widest">
                <span>Payout: 1.95X</span>
                <span className="w-1 h-1 rounded-full bg-gray-700"></span>
                <span className="text-magenta-500/60 italic">High Yield</span>
            </div>
        </button>
      </div>

      {betPlaced && (
        <div className="glass p-6 rounded-2xl flex items-center justify-between border-2 border-cyan-500/30 bg-cyan-500/5 animate-pulse shadow-xl">
            <div className="flex items-center gap-4">
                <div className="relative">
                    <div className="w-12 h-12 rounded-full border-4 border-cyan-500/20 border-t-cyan-500 animate-spin"></div>
                    <Zap size={16} className="absolute inset-0 m-auto text-cyan-400" />
                </div>
                <div>
                    <span className="text-[10px] text-gray-400 block tracking-[0.3em] font-black uppercase mb-1">Position Active</span>
                    <span className="font-orbitron font-black text-white text-lg tracking-widest">RESOLUTION IN {roundCountdown}S</span>
                </div>
            </div>
            <div className="text-right hidden sm:block">
                <span className="text-[10px] text-gray-500 block font-black uppercase tracking-widest mb-1">Exposure</span>
                <span className={`font-orbitron font-black text-xl ${betPlaced === 'up' ? 'text-cyan-400' : 'text-magenta-500'}`}>
                    0.05Ξ {betPlaced.toUpperCase()}
                </span>
            </div>
        </div>
      )}
    </div>
  );
};

export default PredictModule;
