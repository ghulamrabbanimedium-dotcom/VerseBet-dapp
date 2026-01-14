
import React, { useState, useEffect, useCallback } from 'react';
import { 
  Rocket, 
  Dices, 
  Trophy, 
  TrendingUp, 
  Wallet, 
  LayoutDashboard,
  Volume2,
  VolumeX
} from 'lucide-react';
import HomeModule from './components/HomeModule';
import CrashModule from './components/CrashModule';
import DiceModule from './components/DiceModule';
import VersePotModule from './components/VersePotModule';
import PredictModule from './components/PredictModule';
import WalletModule from './components/WalletModule';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import ChatPanel from './components/ChatPanel';
import Toast from './components/Toast';
import { audio } from './utils/audio';

export type ActiveModule = 'home' | 'crash' | 'dice' | 'pot' | 'predict' | 'wallet';

const App: React.FC = () => {
  // Balance is now in high-volume VERSE tokens
  const [balance, setBalance] = useState<number>(125000);
  const [activeModule, setActiveModule] = useState<ActiveModule>('home');
  const [toasts, setToasts] = useState<{ id: number; message: string; type: 'success' | 'error' }[]>([]);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  useEffect(() => {
    audio.setEnabled(soundEnabled);
  }, [soundEnabled]);

  const addToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type }]);
    audio.playToast(type);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  }, []);

  const updateBalance = useCallback((amount: number) => {
    setBalance(prev => Math.max(0, parseFloat((prev + amount).toFixed(2))));
  }, []);

  const renderModule = () => {
    switch (activeModule) {
      case 'home': return <HomeModule onNavigate={setActiveModule} balance={balance} />;
      case 'crash': return <CrashModule balance={balance} updateBalance={updateBalance} addToast={addToast} />;
      case 'dice': return <DiceModule balance={balance} updateBalance={updateBalance} addToast={addToast} />;
      case 'pot': return <VersePotModule balance={balance} updateBalance={updateBalance} addToast={addToast} />;
      case 'predict': return <PredictModule balance={balance} updateBalance={updateBalance} addToast={addToast} />;
      case 'wallet': return <WalletModule balance={balance} updateBalance={updateBalance} addToast={addToast} />;
      default: return <HomeModule onNavigate={setActiveModule} balance={balance} />;
    }
  };

  return (
    <div className="flex flex-col h-screen bg-[#050505] overflow-hidden text-white font-rajdhani selection:bg-cyan-500/30">
      <Header 
        balance={balance} 
        activeModule={activeModule}
        onModuleChange={setActiveModule}
        onMobileMenuToggle={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        addToast={addToast}
        soundEnabled={soundEnabled}
        onSoundToggle={() => setSoundEnabled(!soundEnabled)}
      />

      <div className="flex flex-1 overflow-hidden">
        <Sidebar 
          activeModule={activeModule} 
          onModuleChange={setActiveModule} 
        />

        <main className="flex-1 relative overflow-y-auto overflow-x-hidden p-4 md:p-8 custom-scrollbar">
          <div className="max-w-6xl mx-auto h-full">
            {renderModule()}
          </div>
        </main>

        <ChatPanel />
      </div>

      {/* Mobile Navigation */}
      <div className="md:hidden glass border-t border-white/10 flex justify-around items-center p-2 fixed bottom-0 left-0 right-0 z-50 h-20">
        <button onClick={() => setActiveModule('home')} className={`flex flex-col items-center flex-1 ${activeModule === 'home' ? 'text-cyan-400' : 'text-gray-400'}`}>
          <LayoutDashboard size={22} />
          <span className="text-[10px] mt-1 font-orbitron uppercase">Lobby</span>
        </button>
        <button onClick={() => setActiveModule('crash')} className={`flex flex-col items-center flex-1 ${activeModule === 'crash' ? 'text-cyan-400' : 'text-gray-400'}`}>
          <Rocket size={22} />
          <span className="text-[10px] mt-1 font-orbitron uppercase">CRASH</span>
        </button>
        <button onClick={() => setActiveModule('dice')} className={`flex flex-col items-center flex-1 ${activeModule === 'dice' ? 'text-cyan-400' : 'text-gray-400'}`}>
          <Dices size={22} />
          <span className="text-[10px] mt-1 font-orbitron uppercase">DICE</span>
        </button>
        <button onClick={() => setActiveModule('pot')} className={`flex flex-col items-center flex-1 ${activeModule === 'pot' ? 'text-cyan-400' : 'text-gray-400'}`}>
          <Trophy size={22} />
          <span className="text-[10px] mt-1 font-orbitron uppercase">POT</span>
        </button>
        <button onClick={() => setActiveModule('wallet')} className={`flex flex-col items-center flex-1 ${activeModule === 'wallet' ? 'text-cyan-400' : 'text-gray-400'}`}>
          <Wallet size={22} />
          <span className="text-[10px] mt-1 font-orbitron uppercase">WALLET</span>
        </button>
      </div>

      <div className="fixed top-24 right-4 z-[9999] flex flex-col gap-2 max-w-[calc(100vw-2rem)]">
        {toasts.map(toast => (
          <Toast key={toast.id} message={toast.message} type={toast.type} />
        ))}
      </div>
    </div>
  );
};

export default App;
