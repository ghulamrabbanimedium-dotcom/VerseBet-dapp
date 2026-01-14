
import React, { useState, useEffect } from 'react';
import { MessageSquare, Send } from 'lucide-react';

const ChatPanel: React.FC = () => {
  const [messages, setMessages] = useState([
    { id: 1, user: 'Nova_9', text: 'Just cashed out at 4.5x! LFG', color: 'cyan' },
    { id: 2, user: 'CryptoK', text: 'Crash logic is wild today', color: 'gray' },
    { id: 3, user: 'BitWhale', text: 'Anyone in the Verse Pot?', color: 'magenta' },
    { id: 4, user: 'System', text: 'User 0x21... won 1.2 ETH on Dice!', color: 'yellow' },
  ]);
  const [input, setInput] = useState('');

  const sendMessage = () => {
    if (!input.trim()) return;
    setMessages(prev => [...prev, { id: Date.now(), user: 'You', text: input, color: 'white' }]);
    setInput('');
  };

  return (
    <aside className="hidden lg:flex flex-col w-80 border-l border-white/5 h-full">
      <div className="p-4 border-b border-white/5 flex items-center justify-between">
        <h3 className="font-orbitron font-black text-xs tracking-widest flex items-center gap-2">
            <MessageSquare size={14} /> LIVE FEED
        </h3>
        <div className="flex items-center gap-1">
            <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></div>
            <span className="text-[10px] text-gray-500">1,244 ONLINE</span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
        {messages.map((m) => (
            <div key={m.id} className="glass p-3 rounded-xl border border-white/5 hover:border-white/20 transition-all">
                <div className="flex items-center justify-between mb-1">
                    <span className={`text-[10px] font-black tracking-widest uppercase ${
                        m.color === 'cyan' ? 'text-cyan-400' : 
                        m.color === 'magenta' ? 'text-magenta-400' : 
                        m.color === 'yellow' ? 'text-yellow-400' : 'text-gray-400'
                    }`}>
                        {m.user}
                    </span>
                    <span className="text-[9px] text-gray-600 font-mono">14:02</span>
                </div>
                <p className="text-xs text-gray-300 leading-tight">{m.text}</p>
            </div>
        ))}
      </div>

      <div className="p-4 bg-black/40 border-t border-white/5">
        <div className="relative">
            <input 
                type="text" 
                placeholder="Join the grid..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
                className="w-full bg-black/60 border border-white/10 rounded-full py-2 px-4 pr-10 text-xs text-white outline-none focus:border-cyan-400 transition-all"
            />
            <button 
                onClick={sendMessage}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-cyan-500 hover:text-cyan-400"
            >
                <Send size={14} />
            </button>
        </div>
      </div>
    </aside>
  );
};

export default ChatPanel;
