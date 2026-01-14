
import React from 'react';

interface ToastProps {
  message: string;
  type: 'success' | 'error';
}

const Toast: React.FC<ToastProps> = ({ message, type }) => {
  return (
    <div className={`glass px-4 py-3 rounded-xl border-l-4 flex items-center gap-3 animate-in slide-in-from-right-full duration-300 ${
        type === 'success' ? 'border-cyan-500 shadow-[0_0_15px_rgba(0,255,255,0.2)]' : 'border-magenta-500 shadow-[0_0_15px_rgba(255,0,255,0.2)]'
    }`}>
        <div className={`w-2 h-2 rounded-full ${type === 'success' ? 'bg-cyan-500 shadow-[0_0_5px_#00FFFF]' : 'bg-magenta-500 shadow-[0_0_5px_#FF00FF]'}`}></div>
        <span className="text-xs font-bold tracking-widest uppercase">{message}</span>
    </div>
  );
};

export default Toast;
