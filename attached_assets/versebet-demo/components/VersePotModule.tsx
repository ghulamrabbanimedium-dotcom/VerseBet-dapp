
import React, { useState, useEffect, useMemo } from 'react';
import { Trophy, Users, Zap, Timer, Crown, ShieldAlert } from 'lucide-react';

interface VersePotModuleProps {
  balance: number;
  updateBalance: (amount: number) => void;
  addToast: (msg: string, type?: 'success' | 'error') => void;
}

const VersePotModule: React.FC<VersePotModuleProps> = ({ balance, updateBalance, addToast }) => {
  const [potValue, setPotValue] = useState(1250000); // High initial pot
  const [countdown, setCountdown] = useState(124);
  const [participants, setParticipants] = useState([
    { id: 1, address: '0x32...f81', amount: 450000, isWhale: true },
    { id: 2, address: '0x1A...9c2', amount: 280000, isWhale: true },
    { id: 3, address: '0x99...a11', amount: 150000, isWhale: false },
    { id: 4, address: '0xEE...b52', amount: 80000, isWhale: false },
    { id: 5, address: '0x7C...d44', amount: 5000, isWhale: false },
  ]);

  const userContribution = useMemo(() => {
    return participants.filter(p => p.address === '0xV3...B37').reduce((acc, curr) => acc + curr.amount, 0);
  }, [participants]);

  const winChance = useMemo(() => {
    if (potValue === 0) return 0;
    return parseFloat(((userContribution / potValue) * 100).toFixed(2));
  }, [userContribution, potValue]);

  useEffect(() => {
    const timer = setInterval(() => {
      setCountdown(prev => (prev > 0 ? prev - 1 : 180));
      if (Math.random() > 0.94) {
        const joinAmount = Math.floor(Math.random() * 5000) + 100;
        setPotValue(p => p + joinAmount);
        setParticipants(prev => [{ id: Date.now(), address: '0x' + Math.random().toString(16).slice(2, 5) + '...anon', amount: joinAmount, isWhale: joinAmount > 50000 }, ...prev].slice(0, 15));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatPot = (num: number) => {
    if (num >= 1000000) return (num / 1000000).toFixed(2) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
    return num.toLocaleString();
  };

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const joinPot = () => {
    const cost = 10000;
    if (balance < cost) {
      addToast("Requires 10,000 VERSE for entry!", "error");
      return;
    }
    updateBalance(-cost);
    setPotValue(prev => prev + cost);
    setParticipants(prev => [{ id: Date.now(), address: '0xV3...B37', amount: cost, isWhale: false }, ...prev]);
    addToast("Tickets secured! Winning probability recalculated.", "success");
  };

  return (
    <div className="flex flex-col gap-6 md:gap-8 items-center animate-in zoom-in duration-700 pb-28 md:pb-12 px-2">
      <div className="relative w-64 h-64 md:w-[400px] md:h-[400px]">
        <svg className="w-full h-full -rotate-90">
            <circle cx="50%" cy="50%" r="45%" className="fill-none stroke-white/5 stroke-[8] md:stroke-[12]" />
            <circle 
                cx="50%" cy="50%" r="45%" 
                className="fill-none stroke-cyan-500 stroke-[8] md:stroke-[12] transition-all duration-1000 ease-out" 
                strokeDasharray="1200" 
                strokeDashoffset={1200 - ((countdown / 180) * 1200)}
                strokeLinecap="round"
            />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6">
            <div className="flex items-center gap-1.5 mb-1 md:mb-2">
                <Crown size={16} className="text-yellow-400 animate-bounce md:w-5" />
                <span className="text-gray-400 text-[8px] md:text-[10px] tracking-[0.4em] font-black uppercase">Grand Verse Pot</span>
            </div>
            <div className="font-orbitron text-4xl md:text-6xl font-black text-white mb-1 md:mb-2 flex items-center gap-2 drop-shadow-[0_0_15px_rgba(0,255,255,0.4)]">
                {formatPot(potValue)}
            </div>
            <div className="flex flex-col items-center gap-1 mt-2 md:mt-4">
                <div className="flex items-center gap-2 md:gap-3 glass px-4 md:px-6 py-1.5 md:py-2 rounded-xl md:rounded-2xl border border-magenta-500/30 bg-magenta-500/5">
                    <Timer size={16} className="text-magenta-500 md:w-5" />
                    <span className="font-orbitron text-xl md:text-2xl font-black text-magenta-500">
                        {formatTime(countdown)}
                    </span>
                </div>
                <span className="text-[7px] md:text-[9px] text-gray-500 tracking-[0.4em] font-black uppercase mt-1.5 md:mt-2">Protocol Reset In</span>
            </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 w-full max-w-4xl px-2">
        <div className="glass p-6 md:p-8 rounded-3xl border border-white/10 flex flex-col gap-4 shadow-xl">
            <div className="flex items-center gap-3">
                <Zap size={18} className="text-cyan-400" />
                <h3 className="font-orbitron font-black text-[10px] md:text-xs tracking-widest uppercase">My Grid Statistics</h3>
            </div>
            <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col">
                    <span className="text-[8px] md:text-[10px] text-gray-500 uppercase font-black tracking-widest mb-1">Staked V</span>
                    <span className="font-orbitron text-lg md:text-xl font-black text-white">{userContribution.toLocaleString()}</span>
                </div>
                <div className="flex flex-col items-end">
                    <span className="text-[8px] md:text-[10px] text-gray-500 uppercase font-black tracking-widest mb-1">Win Probability</span>
                    <span className="font-orbitron text-lg md:text-xl font-black text-cyan-400">{winChance}%</span>
                </div>
            </div>
            <div className="w-full h-1.5 md:h-2 bg-black/40 rounded-full overflow-hidden border border-white/5">
                <div className="h-full bg-cyan-500 transition-all duration-1000 shadow-[0_0_10px_#00FFFF]" style={{ width: `${winChance}%` }}></div>
            </div>
        </div>

        <div className="glass p-6 md:p-8 rounded-3xl border border-white/10 flex flex-col gap-4 items-center justify-center">
            <div className="flex flex-col items-center gap-2 text-center">
                <div className="flex items-center gap-2">
                    <ShieldAlert size={14} className="text-magenta-500" />
                    <span className="text-[8px] text-gray-500 font-black uppercase tracking-widest">Entry Fee: 10,000 VERSE</span>
                </div>
                <button 
                    onClick={joinPot}
                    className="w-full md:w-auto px-10 py-4 md:py-5 rounded-2xl bg-gradient-to-r from-cyan-500 via-blue-500 to-magenta-500 text-[#050505] font-orbitron font-black text-lg md:text-xl hover:shadow-[0_0_40px_rgba(0,255,255,0.4)] transition-all active:scale-95 uppercase tracking-widest"
                >
                    Buy Entry
                </button>
            </div>
        </div>
      </div>

      <div className="w-full max-w-4xl glass p-5 md:p-8 rounded-3xl border border-white/10 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between mb-4 md:mb-6">
            <h3 className="text-[9px] md:text-xs text-gray-400 font-black tracking-[0.4em] uppercase flex items-center gap-2 md:gap-3">
                <Users size={16} className="text-cyan-500" />
                Contributor Stream
            </h3>
            <span className="text-[8px] md:text-[10px] font-mono text-cyan-500 font-bold uppercase">{participants.length} Active Nodes</span>
        </div>
        <div className="flex gap-4 overflow-x-auto pb-4 scroll-smooth custom-scrollbar">
            {participants.map((p) => (
                <div key={p.id} className={`flex-shrink-0 flex flex-col gap-3 glass bg-black/40 border p-4 rounded-2xl min-w-[180px] md:min-w-[200px] transition-all hover:border-white/20 ${p.isWhale ? 'border-yellow-500/30' : 'border-white/5'}`}>
                    <div className="flex items-center justify-between">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center border ${p.isWhale ? 'bg-yellow-500/10 border-yellow-500/20 text-yellow-500' : 'bg-white/5 border-white/10 text-gray-400'}`}>
                            {p.isWhale ? <Crown size={18} /> : <Zap size={18} />}
                        </div>
                        <span className="font-orbitron font-black text-sm text-cyan-400">{formatPot(p.amount)} V</span>
                    </div>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-mono text-gray-300 mb-0.5">{p.address}</span>
                        <span className={`text-[8px] font-black uppercase tracking-[0.2em] ${p.isWhale ? 'text-yellow-500' : 'text-gray-600'}`}>
                            {p.isWhale ? 'Whale Entity' : 'Node Participant'}
                        </span>
                    </div>
                </div>
            ))}
        </div>
      </div>
    </div>
  );
};

export default VersePotModule;
