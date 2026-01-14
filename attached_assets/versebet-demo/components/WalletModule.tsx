
import React, { useState } from 'react';
import { ArrowUpRight, ArrowDownLeft, Copy, CheckCircle, Clock } from 'lucide-react';

interface WalletModuleProps {
  balance: number;
  updateBalance: (amount: number) => void;
  addToast: (msg: string, type?: 'success' | 'error') => void;
}

const WalletModule: React.FC<WalletModuleProps> = ({ balance, updateBalance, addToast }) => {
  const [withdrawAmount, setWithdrawAmount] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [history, setHistory] = useState([
    { id: 1, type: 'Deposit', amount: '+0.5000', date: '2023-11-20 14:22', status: 'Completed' },
    { id: 2, type: 'Withdraw', amount: '-0.2000', date: '2023-11-19 18:05', status: 'Completed' },
    { id: 3, type: 'Deposit', amount: '+1.0000', date: '2023-11-18 09:41', status: 'Completed' },
  ]);

  const handleWithdraw = () => {
    const amt = parseFloat(withdrawAmount);
    if (isNaN(amt) || amt <= 0) {
      addToast("Invalid amount", "error");
      return;
    }
    if (amt > balance) {
      addToast("Insufficient balance", "error");
      return;
    }

    setIsProcessing(true);
    setTimeout(() => {
      updateBalance(-amt);
      setHistory(prev => [{
        id: Date.now(),
        type: 'Withdraw',
        amount: `-${amt.toFixed(4)}`,
        date: new Date().toISOString().replace('T', ' ').slice(0, 16),
        status: 'Completed'
      }, ...prev]);
      setIsProcessing(false);
      setWithdrawAmount('');
      addToast(`Withdrawal of ${amt} ETH successful.`, "success");
    }, 2000);
  };

  return (
    <div className="flex flex-col gap-8 animate-in fade-in duration-500">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Deposit Card */}
        <div className="glass p-8 rounded-3xl flex flex-col gap-6 relative overflow-hidden group">
            <div className="absolute top-0 left-0 w-1 h-full bg-cyan-500"></div>
            <h2 className="font-orbitron text-xl font-black flex items-center gap-2">
                <ArrowDownLeft className="text-cyan-400" /> DEPOSIT
            </h2>
            
            <div className="flex flex-col items-center gap-4 py-4">
                <div className="w-40 h-40 bg-white p-2 rounded-xl border-4 border-cyan-500/20 group-hover:scale-105 transition-transform">
                    {/* Placeholder for actual QR */}
                    <div className="w-full h-full bg-[repeating-linear-gradient(45deg,#000,#000_10px,#fff_10px,#fff_20px)] opacity-50"></div>
                </div>
                <div className="w-full">
                    <label className="text-[10px] text-gray-500 font-bold tracking-widest block mb-2">YOUR ETH DEPOSIT ADDRESS</label>
                    <div className="flex items-center bg-black/40 border border-white/10 rounded-lg p-3">
                        <span className="flex-1 font-mono text-xs text-gray-400 truncate">0xV3R5b1f87c5691234567890B377</span>
                        <button 
                            onClick={() => addToast("Address copied!")}
                            className="text-gray-500 hover:text-cyan-400 p-1"
                        >
                            <Copy size={16} />
                        </button>
                    </div>
                </div>
                <p className="text-[10px] text-gray-500 italic text-center">
                    Only send ETH to this address. Funds sent via other networks may be lost permanently.
                </p>
            </div>
        </div>

        {/* Withdraw Card */}
        <div className="glass p-8 rounded-3xl flex flex-col gap-6 relative overflow-hidden group">
            <div className="absolute top-0 right-0 w-1 h-full bg-magenta-500"></div>
            <h2 className="font-orbitron text-xl font-black flex items-center gap-2">
                <ArrowUpRight className="text-magenta-500" /> WITHDRAW
            </h2>

            <div className="flex flex-col gap-4">
                <div>
                    <div className="flex justify-between items-center mb-2">
                        <label className="text-[10px] text-gray-500 font-bold tracking-widest">AMOUNT (ETH)</label>
                        <span className="text-[10px] text-cyan-400">Available: {balance.toFixed(4)}</span>
                    </div>
                    <div className="relative">
                        <input 
                            type="number" 
                            placeholder="0.00"
                            value={withdrawAmount}
                            onChange={(e) => setWithdrawAmount(e.target.value)}
                            className="w-full bg-black/40 border border-white/10 rounded-lg py-3 px-4 outline-none focus:border-magenta-500 transition-colors"
                        />
                        <button 
                            onClick={() => setWithdrawAmount(balance.toString())}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-magenta-500 hover:text-magenta-400"
                        >
                            MAX
                        </button>
                    </div>
                </div>

                <div>
                    <label className="text-[10px] text-gray-500 font-bold tracking-widest block mb-2">DESTINATION ADDRESS</label>
                    <input 
                        type="text" 
                        placeholder="0x..."
                        className="w-full bg-black/40 border border-white/10 rounded-lg py-3 px-4 outline-none focus:border-magenta-500 transition-colors"
                    />
                </div>

                <div className="bg-black/20 p-4 rounded-xl border border-white/5 flex flex-col gap-2">
                    <div className="flex justify-between text-[10px]">
                        <span className="text-gray-500">Network Fee</span>
                        <span className="text-gray-300">0.0002 ETH</span>
                    </div>
                    <div className="flex justify-between text-xs font-bold border-t border-white/5 pt-2">
                        <span className="text-gray-400">Total Receive</span>
                        <span className="text-white">{Math.max(0, (parseFloat(withdrawAmount || '0') - 0.0002)).toFixed(4)} ETH</span>
                    </div>
                </div>

                <button 
                    onClick={handleWithdraw}
                    disabled={isProcessing}
                    className={`w-full py-4 rounded-xl font-orbitron font-black text-lg tracking-widest transition-all ${
                        isProcessing ? 'bg-gray-800 text-gray-500' : 'bg-magenta-500 text-black hover:shadow-[0_0_30px_rgba(255,0,255,0.4)] active:scale-95'
                    }`}
                >
                    {isProcessing ? 'PROCESSING...' : 'REQUEST WITHDRAWAL'}
                </button>
            </div>
        </div>
      </div>

      {/* History Table */}
      <div className="glass rounded-3xl overflow-hidden">
        <div className="p-6 border-b border-white/5">
            <h3 className="font-orbitron font-black text-sm tracking-[0.2em]">TRANSACTION HISTORY</h3>
        </div>
        <div className="overflow-x-auto">
            <table className="w-full text-left">
                <thead className="text-[10px] text-gray-500 tracking-widest uppercase bg-black/20">
                    <tr>
                        <th className="px-6 py-4 font-bold">Type</th>
                        <th className="px-6 py-4 font-bold">Amount</th>
                        <th className="px-6 py-4 font-bold">Date</th>
                        <th className="px-6 py-4 font-bold text-right">Status</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                    {history.map((tx) => (
                        <tr key={tx.id} className="hover:bg-white/5 transition-colors">
                            <td className="px-6 py-4">
                                <div className="flex items-center gap-2">
                                    {tx.type === 'Deposit' ? <ArrowDownLeft size={14} className="text-cyan-400" /> : <ArrowUpRight size={14} className="text-magenta-500" />}
                                    <span className="text-sm font-medium">{tx.type}</span>
                                </div>
                            </td>
                            <td className={`px-6 py-4 text-sm font-bold ${tx.amount.startsWith('+') ? 'text-cyan-400' : 'text-magenta-400'}`}>
                                {tx.amount} ETH
                            </td>
                            <td className="px-6 py-4 text-xs text-gray-500 font-mono">{tx.date}</td>
                            <td className="px-6 py-4 text-right">
                                <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-cyan-500/10 text-cyan-400 text-[10px] font-bold">
                                    <CheckCircle size={10} /> {tx.status}
                                </span>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
      </div>
    </div>
  );
};

export default WalletModule;
