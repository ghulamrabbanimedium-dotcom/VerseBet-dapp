import { createConfig, http, connect, disconnect, getAccount, watchAccount, reconnect } from '@wagmi/core';
import { polygon } from '@wagmi/core/chains';
import { injected, walletConnect } from '@wagmi/connectors';

const projectId = '5d831ec9e37d9aca512a614cebc15bb8';

const wagmiConfig = createConfig({
  chains: [polygon],
  connectors: [
    injected(),
    walletConnect({ 
      projectId,
      metadata: {
        name: 'VerseBet',
        description: 'Elite Crypto Casino on Polygon',
        url: window.location.origin,
        icons: ['https://avatars.githubusercontent.com/u/37784886']
      },
      showQrModal: true
    }),
  ],
  transports: {
    [polygon.id]: http('https://polygon-rpc.com'),
  },
});

let modal = null;
let stateCallbacks = [];
let accountCallbacks = [];

async function initModal() {
  if (modal) {
    console.log("Wallet already initialized, returning existing modal");
    return modal;
  }
  
  try {
    await reconnect(wagmiConfig);
    console.log("Wagmi reconnect completed");
  } catch (e) {
    console.warn("Reconnect failed (probably no previous session):", e);
  }
  
  watchAccount(wagmiConfig, {
    onChange: (account) => {
      console.log("Wagmi account changed:", account);
      accountCallbacks.forEach(cb => {
        try {
          cb({
            address: account.address,
            isConnected: account.isConnected,
            status: account.status,
            allAccounts: []
          });
        } catch (e) {
          console.error("Account callback error:", e);
        }
      });
    }
  });
  
  modal = {
    open: async (options) => {
      const account = getAccount(wagmiConfig);
      
      if (options?.view === 'Account' && account.isConnected) {
        const shouldDisconnect = confirm("You are connected as " + account.address.substring(0, 6) + "..." + account.address.substring(38) + "\n\nDo you want to disconnect?");
        if (shouldDisconnect) {
          await disconnect(wagmiConfig);
        }
        return;
      }
      
      try {
        const connectorToUse = wagmiConfig.connectors.find(c => c.name === 'MetaMask') || wagmiConfig.connectors[0];
        
        const result = await connect(wagmiConfig, { 
          connector: connectorToUse
        });
        
        stateCallbacks.forEach(cb => {
          try { cb({ open: false }); } catch (e) {}
        });
        
        return result;
      } catch (e) {
        console.error('Connection failed:', e);
        stateCallbacks.forEach(cb => {
          try { cb({ open: false }); } catch (e2) {}
        });
        throw e;
      }
    },
    
    disconnect: async () => {
      await disconnect(wagmiConfig);
    },
    
    getAddress: () => {
      const account = getAccount(wagmiConfig);
      return account.address || null;
    },
    
    getIsConnected: () => {
      const account = getAccount(wagmiConfig);
      return account.isConnected;
    },
    
    getWalletProvider: async () => {
      const account = getAccount(wagmiConfig);
      if (account.connector) {
        try {
          return await account.connector.getProvider();
        } catch (e) {
          console.warn("Could not get provider:", e);
        }
      }
      return null;
    },
    
    subscribeState: (callback) => {
      stateCallbacks.push(callback);
      return () => {
        stateCallbacks = stateCallbacks.filter(cb => cb !== callback);
      };
    },
    
    subscribeAccount: (callback) => {
      accountCallbacks.push(callback);
      const account = getAccount(wagmiConfig);
      if (account.address) {
        setTimeout(() => {
          callback({
            address: account.address,
            isConnected: account.isConnected,
            status: account.status,
            allAccounts: []
          });
        }, 100);
      }
      return () => {
        accountCallbacks = accountCallbacks.filter(cb => cb !== callback);
      };
    }
  };
  
  console.log("Wagmi wallet modal created successfully");
  return modal;
}

function getModal() {
  return modal;
}

export { initModal, getModal, polygon, wagmiConfig };
