
import React from 'react';
import { Wallet, Copy, Volume2, VolumeX, ShieldCheck } from 'lucide-react';
import { ActiveModule } from '../App';

interface HeaderProps {
  balance: number;
  activeModule: ActiveModule;
  onModuleChange: (module: ActiveModule) => void;
  onMobileMenuToggle: () => void;
  addToast: (msg: string, type?: 'success' | 'error') => void;
  soundEnabled: boolean;
  onSoundToggle: () => void;
}

const Header: React.FC<HeaderProps> = ({ balance, activeModule, onModuleChange, onMobileMenuToggle, addToast, soundEnabled, onSoundToggle }) => {
  const walletAddress = "0xV3R5...B377";

  const copyToClipboard = () => {
    navigator.clipboard.writeText("0xV3R5b1f87c5691234567890B377");
    addToast("Wallet address copied!", "success");
  };

  const formatBalance = (num: number) => {
    if (num >= 1000000) return (num / 1000000).toFixed(2) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
    return num.toLocaleString();
  };

  return (
    <header className="glass z-[100] sticky top-0 px-4 md:px-10 py-3 md:py-4 flex items-center justify-between border-b border-white/10 backdrop-blur-2xl h-20">
      {/* Brand Section */}
      <div className="flex items-center gap-3 md:gap-6">
        <div 
          className="flex items-center gap-2 md:gap-3 cursor-pointer group"
          onClick={() => onModuleChange('home')}
        >
          <div className="w-10 h-10 flex items-center justify-center bg-gradient-to-tr from-cyan-400 to-magenta-500 rounded-xl shadow-[0_0_20px_rgba(0,255,255,0.4)] transition-all">
            <span className="font-orbitron font-black text-white text-xl md:text-2xl italic select-none">V</span>
          </div>
          <div className="hidden sm:flex flex-col">
            <h1 className="font-orbitron text-lg md:text-xl tracking-tighter font-black text-white leading-none">
              VERSE<span className="text-cyan-400">BET</span>
            </h1>
            <span className="text-[8px] text-gray-500 font-bold tracking-[0.4em] uppercase">Protocol</span>
          </div>
        </div>
      </div>

      {/* Center HUD Section */}
      <div className="flex items-center gap-3 md:gap-6 glass px-3 md:px-6 py-2 rounded-xl md:rounded-2xl border border-white/5 shadow-2xl overflow-hidden">
        <div className="hidden lg:flex items-center gap-4 border-r border-white/10 pr-6">
            <div className="w-8 h-8 rounded-full bg-cyan-500/10 flex items-center justify-center text-cyan-400 border border-cyan-500/20">
                <ShieldCheck size={16} />
            </div>
            <div className="flex flex-col">
                <span className="text-[9px] text-gray-500 font-bold tracking-widest uppercase">Node</span>
                <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-gray-300 font-bold tracking-tight">{walletAddress}</span>
                    <button onClick={copyToClipboard} className="text-gray-500 hover:text-cyan-400 transition-colors">
                        <Copy size={12} />
                    </button>
                </div>
            </div>
        </div>

        <div className="flex flex-col items-center min-w-[70px] md:min-w-[100px]">
            <span className="text-[8px] md:text-[9px] text-gray-500 font-bold tracking-widest uppercase mb-0.5">Verse Credits</span>
            <div className="flex items-center gap-2">
                <span className="text-lg md:text-xl font-orbitron font-black text-white tracking-wider flex items-center gap-1">
                    <span className="text-cyan-400 text-sm md:text-base">V</span>{formatBalance(balance)}
                </span>
                <div className="w-px h-4 bg-white/10 hidden sm:block"></div>
                <span className="text-[9px] font-bold text-gray-500 font-mono hidden md:inline-block">LIVE_SYS_DATA</span>
            </div>
        </div>

        <button 
          onClick={onSoundToggle}
          className={`p-1.5 md:p-2 rounded-lg transition-all ${soundEnabled ? 'text-cyan-400 bg-cyan-500/10' : 'text-gray-600 bg-white/5'}`}
        >
          {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
        </button>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-2">
        <button 
          onClick={() => onModuleChange('wallet')}
          className="px-3 md:px-6 py-2 rounded-lg md:rounded-xl bg-cyan-500 text-[#050505] font-orbitron font-black tracking-widest text-[10px] md:text-xs hover:bg-cyan-400 transition-all active:scale-95 shadow-[0_0_15px_rgba(0,255,255,0.3)]"
        >
          {activeModule === 'wallet' ? 'SYSTEM' : 'DEPOSIT'}
        </button>
      </div>
    </header>
  );
};

export default Header;
