
import React from 'react';
import { Rocket, Dices, Trophy, TrendingUp, Wallet, LayoutDashboard } from 'lucide-react';
import { ActiveModule } from '../App';

interface SidebarProps {
  activeModule: ActiveModule;
  onModuleChange: (module: ActiveModule) => void;
}

const Sidebar: React.FC<SidebarProps> = ({ activeModule, onModuleChange }) => {
  const navItems: { id: ActiveModule; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: 'DASHBOARD', icon: <LayoutDashboard size={22} /> },
    { id: 'crash', label: 'CRASH GAME', icon: <Rocket size={22} /> },
    { id: 'dice', label: 'NEON DICE', icon: <Dices size={22} /> },
    { id: 'pot', label: 'VERSE POT', icon: <Trophy size={22} /> },
    { id: 'predict', label: 'BTC PREDICT', icon: <TrendingUp size={22} /> },
    { id: 'wallet', label: 'MY WALLET', icon: <Wallet size={22} /> },
  ];

  return (
    <aside className="hidden md:flex flex-col w-24 bg-[#050505] border-r border-white/10 py-10 items-center gap-8 relative z-50">
      <div className="absolute top-0 right-0 w-px h-full bg-gradient-to-b from-transparent via-cyan-500/20 to-transparent"></div>
      
      {navItems.map((item) => (
        <button
          key={item.id}
          onClick={() => onModuleChange(item.id)}
          className={`sidebar-item relative flex flex-col items-center justify-center w-16 h-16 rounded-2xl transition-all duration-500 group ${
            activeModule === item.id 
              ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-400/30 shadow-[0_0_20px_rgba(0,255,255,0.15)] scale-110' 
              : 'text-gray-500 hover:text-white hover:bg-white/5'
          }`}
        >
          <div className={`${activeModule === item.id ? 'animate-pulse' : 'group-hover:scale-110 transition-transform duration-300'}`}>
            {item.icon}
          </div>
          
          {/* Tooltip Label */}
          <div className="sidebar-label absolute left-24 bg-[#0A0A0F] border border-cyan-500/30 px-4 py-2 rounded-lg text-[10px] tracking-[0.3em] font-black pointer-events-none z-[100] whitespace-nowrap shadow-[0_0_25px_rgba(0,0,0,0.8)] text-cyan-400 backdrop-blur-xl">
            {item.label}
          </div>

          {/* Active indicator bar */}
          {activeModule === item.id && (
            <div className="absolute -left-4 w-1.5 h-10 bg-cyan-400 rounded-r-full shadow-[0_0_15px_#00FFFF] animate-in slide-in-from-left duration-300"></div>
          )}
        </button>
      ))}
    </aside>
  );
};

export default Sidebar;
