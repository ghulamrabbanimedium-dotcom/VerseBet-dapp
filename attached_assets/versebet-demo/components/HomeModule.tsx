
import React, { useState, useEffect } from 'react';
import { Rocket, Dices, Trophy, TrendingUp, Zap, Users, Award } from 'lucide-react';
import { ActiveModule } from '../App';
import { audio } from '../utils/audio';

interface HomeModuleProps {
  onNavigate: (module: ActiveModule) => void;
  balance: number;
}

const HomeModule: React.FC<HomeModuleProps> = ({ onNavigate, balance }) => {
  const [volume, setVolume] = useState(12480200);
  const [liveWins, setLiveWins] = useState([
    { id: 1, user: '0x8f3...c92', amount: 12500, game: 'The Rocket' },
    { id: 2, user: 'anonymous', amount: 5200, game: 'Verse Pot' },
    { id: 3, user: 'cyber_king', amount: 450, game: 'Neon Dice' },
  ]);

  useEffect(() => {
    const volumeInterval = setInterval(() => {
      setVolume(prev => prev + Math.floor(Math.random() * 5000));
    }, 3000);

    const winInterval = setInterval(() => {
      const games = ['The Rocket', 'Neon Dice', 'Verse Pot', 'BTC Predict'];
      const users = ['0x1a2...f5', 'void_runner', 'neon_ghost', 'whale_watcher', 'anonymous'];
      const newWin = {
        id: Date.now(),
        user: users[Math.floor(Math.random() * users.length)],
        amount: Math.floor(Math.random() * 15000) + 100,
        game: games[Math.floor(Math.random() * games.length)]
      };
      setLiveWins(prev => [newWin, ...prev.slice(0, 4)]);
    }, 8000);

    return () => {
      clearInterval(volumeInterval);
      clearInterval(winInterval);
    };
  }, []);

  const handleGameClick = (module: ActiveModule) => {
    audio.playBet();
    onNavigate(module);
  };

  const formatVolume = (num: number) => {
    return (num / 1000).toLocaleString(undefined, { maximumFractionDigits: 0 }) + 'K';
  };

  return (
    <div className="flex flex-col gap-6 md:gap-8 animate-in fade-in slide-in-from-bottom-4 duration-1000 pb-20 md:pb-0">
      {/* Hero Stats Bar with Cyber Glow */}
      <div className="glass px-6 md:px-8 py-5 rounded-3xl flex flex-wrap items-center justify-between gap-4 border border-white/10 relative overflow-hidden group">
        <div className="absolute top-0 left-0 w-full h-px bg-gradient-to-r from-transparent via-cyan-500 to-transparent opacity-70 group-hover:opacity-100 transition-opacity"></div>
        <div className="absolute inset-0 bg-[linear-gradient(90deg,transparent_0%,rgba(0,255,255,0.05)_50%,transparent_100%)] -translate-x-full group-hover:translate-x-full transition-transform duration-[2000ms]"></div>
        
        <div className="flex flex-col">
          <span className="text-[9px] md:text-[10px] text-gray-500 font-bold tracking-[0.3em] uppercase mb-1">Cumulative Verse Vol.</span>
          <span className="font-orbitron text-2xl md:text-3xl font-black text-white flex items-center gap-2">
            <span className="text-cyan-400 text-lg animate-pulse">V</span>{formatVolume(volume)}
          </span>
        </div>
        <div className="flex flex-col items-center">
          <span className="text-[9px] md:text-[10px] text-gray-500 font-bold tracking-[0.3em] uppercase flex items-center gap-2 mb-1">
            <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping"></div>
            Grid Nodes Online
          </span>
          <span className="font-orbitron text-2xl md:text-3xl font-black text-white">2,847</span>
        </div>
        <div className="hidden md:flex flex-col items-end">
          <span className="text-[10px] text-gray-500 font-bold tracking-[0.3em] uppercase flex items-center gap-2 mb-1">
            <Award size={14} className="text-yellow-400 animate-bounce" />
            Highest Yield (24h)
          </span>
          <span className="font-orbitron text-3xl font-black text-yellow-400 drop-shadow-[0_0_8px_rgba(250,204,21,0.4)]">425K V</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 md:gap-8">
        {/* Featured Showcase with Matrix Rain Effect */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          <div className="relative glass h-[400px] md:h-[550px] rounded-[2rem] md:rounded-[2.5rem] overflow-hidden border-2 border-white/5 group shadow-2xl">
            {/* Background Layers */}
            <div className="absolute inset-0 bg-[#050505]">
                {/* Cyber Grid Floor */}
                <div className="absolute bottom-0 w-full h-1/2 bg-[linear-gradient(transparent_0%,rgba(0,255,255,0.1)_100%)] opacity-30" 
                     style={{ backgroundImage: 'linear-gradient(rgba(0,255,255,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(0,255,255,0.1) 1px, transparent 1px)', backgroundSize: '40px 40px', transform: 'perspective(500px) rotateX(60deg) translateY(50px)' }}></div>
                
                {/* Holographic Scanlines */}
                <div className="absolute inset-0 pointer-events-none opacity-20 z-10" 
                     style={{ background: 'linear-gradient(rgba(18, 16, 16, 0) 50%, rgba(0, 0, 0, 0.25) 50%), linear-gradient(90deg, rgba(255, 0, 0, 0.06), rgba(0, 255, 0, 0.02), rgba(0, 0, 255, 0.06))', backgroundSize: '100% 4px, 3px 100%' }}></div>
                
                {/* Simulated Matrix Rain / Digital Falling */}
                <div className="absolute inset-0 z-0 opacity-10 flex justify-around pointer-events-none overflow-hidden">
                    {[...Array(15)].map((_, i) => (
                        <div key={i} className="flex flex-col text-cyan-500 text-[10px] font-mono whitespace-nowrap" 
                             style={{ animation: `rocket-pulse ${3 + Math.random() * 5}s linear infinite`, animationDelay: `${Math.random() * 5}s`, opacity: 0.1 + Math.random() }}>
                            {'010101011001011110'.split('').map((char, j) => <span key={j}>{char}</span>)}
                        </div>
                    ))}
                </div>

                <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent z-10"></div>
                <div className="absolute inset-0 opacity-40 bg-[radial-gradient(circle_at_50%_120%,rgba(0,255,255,0.5),transparent_70%)]"></div>
                
                {/* Central Visual: Floating Rocket Terminal */}
                <div className="absolute left-1/2 bottom-40 -translate-x-1/2 animate-[rocket-pulse_4s_ease-in-out_infinite] z-20">
                    <div className="w-12 h-24 md:w-16 md:h-32 bg-gradient-to-t from-gray-700 via-white to-white rounded-full shadow-[0_0_60px_rgba(0,255,255,0.6)] relative border-2 border-cyan-400/50">
                        <div className="absolute top-4 left-1/2 -translate-x-1/2 w-4 h-6 bg-cyan-400/40 rounded-full blur-[2px]"></div>
                        <div className="absolute -bottom-16 left-1/2 -translate-x-1/2 w-10 h-24 bg-gradient-to-t from-transparent via-cyan-500 to-white/80 rounded-full blur-xl animate-pulse"></div>
                    </div>
                </div>
            </div>

            <div className="absolute inset-0 z-30 flex flex-col items-center justify-end pb-12 md:pb-20 px-6 md:px-10 text-center">
              <div className="flex items-center gap-3 mb-2 px-4 py-1.5 glass rounded-full border border-cyan-500/30">
                  <div className="w-2 h-2 rounded-full bg-cyan-500 animate-ping"></div>
                  <span className="text-[10px] font-orbitron font-black text-cyan-400 tracking-[0.3em] uppercase">Status: Mission Ready</span>
              </div>
              <h2 className="font-orbitron text-4xl md:text-6xl font-black text-white tracking-[0.2em] mb-4 italic uppercase drop-shadow-[0_0_15px_rgba(255,255,255,0.2)]">ROCKET <span className="text-cyan-400">PRO</span></h2>
              <p className="text-gray-400 max-w-sm text-sm md:text-lg mb-10 leading-relaxed font-light tracking-wide">Interface with the grid. Stake your VERSE and navigate the multiplier before system crash.</p>
              <button 
                onClick={() => handleGameClick('crash')}
                className="px-12 md:px-20 py-5 md:py-6 bg-cyan-500 text-[#050505] font-orbitron font-black text-xl md:text-2xl rounded-2xl hover:bg-cyan-400 transition-all active:scale-95 flex items-center gap-4 group shadow-[0_0_40px_rgba(0,255,255,0.4)] hover:shadow-[0_0_60px_rgba(0,255,255,0.6)]"
              >
                <Zap size={26} fill="currentColor" className="group-hover:rotate-12 transition-transform" /> START ENGINE
              </button>
            </div>
          </div>
        </div>

        {/* Right Section: Mini Games & Data Stream */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          <div className="grid grid-cols-2 gap-4">
            {[
              { id: 'crash', label: 'THE ROCKET', icon: <Rocket size={24} />, color: 'cyan', delay: '0ms' },
              { id: 'dice', label: 'NEON DICE', icon: <Dices size={24} />, color: 'magenta', delay: '100ms' },
              { id: 'pot', label: 'VERSE POT', icon: <Trophy size={24} />, color: 'yellow', delay: '200ms' },
              { id: 'predict', label: 'BTC PREDICT', icon: <TrendingUp size={24} />, color: 'white', delay: '300ms' },
            ].map((game) => (
              <button 
                key={game.id}
                onClick={() => handleGameClick(game.id as ActiveModule)}
                style={{ animationDelay: game.delay }}
                className="glass p-6 md:p-8 rounded-3xl border border-white/5 flex flex-col items-center gap-4 hover:border-cyan-500/50 transition-all hover:bg-cyan-500/10 group animate-in zoom-in duration-500 fill-mode-backwards"
              >
                <div className={`p-4 rounded-2xl bg-black/50 text-${game.color === 'white' ? 'white' : game.color + '-400'} shadow-[0_0_15px_rgba(0,0,0,0.5)] group-hover:scale-110 transition-transform duration-500 group-hover:shadow-[0_0_20px_currentColor]`}>
                  {game.icon}
                </div>
                <span className="font-orbitron font-bold text-[10px] md:text-[12px] tracking-[0.3em] text-gray-500 group-hover:text-white uppercase transition-colors">{game.label}</span>
              </button>
            ))}
          </div>

          <div className="glass flex-1 rounded-[2.5rem] p-6 md:p-8 border border-white/5 flex flex-col gap-6 overflow-hidden shadow-2xl relative">
            <div className="absolute -top-10 -right-10 w-32 h-32 bg-magenta-500/10 blur-[60px]"></div>
            
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <h3 className="text-[10px] text-gray-400 font-black tracking-[0.5em] uppercase flex items-center gap-3">
                    <div className="w-2 h-2 rounded-full bg-magenta-500 shadow-[0_0_8px_#FF00FF] animate-pulse"></div>
                    GRID_INTEL_FEED
                </h3>
                <span className="text-[10px] font-mono text-cyan-500 opacity-50">SYNC_OK</span>
            </div>

            <div className="flex flex-col gap-4">
              {liveWins.map((win, idx) => (
                <div key={win.id} 
                     className="flex items-center justify-between glass bg-white/5 p-4 rounded-2xl border border-white/5 hover:border-cyan-500/30 transition-all cursor-default group/win"
                     style={{ animationDelay: `${idx * 150}ms` }}>
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-xl bg-black/60 border border-white/10 flex items-center justify-center font-mono text-[10px] text-cyan-400 shadow-inner group-hover/win:text-magenta-400 transition-colors">SYS</div>
                    <div className="flex flex-col">
                      <span className="text-sm font-black text-white group-hover/win:text-cyan-400 transition-colors">{win.user}</span>
                      <span className="text-[8px] text-gray-500 font-bold uppercase tracking-[0.2em]">{win.game}</span>
                    </div>
                  </div>
                  <div className="text-right flex flex-col items-end">
                    <span className="font-orbitron font-black text-sm text-cyan-400 group-hover/win:scale-110 transition-transform">+{win.amount.toLocaleString()} V</span>
                    <div className="w-full h-0.5 bg-cyan-500/20 mt-1 overflow-hidden">
                        <div className="h-full bg-cyan-400 w-full animate-[rocket-pulse_2s_infinite]"></div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Simulated System Log Label at bottom */}
            <div className="mt-auto pt-4 flex justify-center opacity-20 hover:opacity-100 transition-opacity">
                <span className="text-[8px] font-mono tracking-[0.5em] text-gray-400 uppercase">End of Signal Transmission</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default HomeModule;
