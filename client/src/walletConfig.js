import Web3Modal from "web3modal";
import WalletConnectProvider from "@walletconnect/web3-provider";

// Wallet state
let provider = null;
let web3Modal = null;
let signer = null;
let userAddress = null;

const polygon = {
  chainId: 137,
  name: 'Polygon'
};

async function initModal() {
  const providerOptions = {
    walletconnect: {
      package: WalletConnectProvider,
      options: {
        rpc: {
          137: "https://polygon-rpc.com"
        }
      }
    }
  };

  web3Modal = new Web3Modal({
    cacheProvider: true,
    providerOptions,
    theme: "dark"
  });

  // Handle DOM-dependent logic
  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', setupWalletButton);
  } else {
    setupWalletButton();
  }
}

function setupWalletButton() {
  const btn = document.getElementById('walletConnectBtn');
  if (btn) {
    btn.onclick = async () => {
      try {
        const instance = await web3Modal.connect();
        provider = new ethers.providers.Web3Provider(instance);
        signer = provider.getSigner();
        userAddress = await signer.getAddress();
        
        btn.innerText = userAddress.substring(0, 6) + '...' + userAddress.substring(38);
        btn.classList.add('connected');
        
        // Refresh balance
        if (window.updateBalance) window.updateBalance();
        
        // Listen for account changes
        instance.on("accountsChanged", (accounts) => {
          if (accounts.length > 0) {
            userAddress = accounts[0];
            btn.innerText = userAddress.substring(0, 6) + '...' + userAddress.substring(38);
          } else {
            btn.innerText = "Connect Wallet";
            btn.classList.remove('connected');
          }
        });
      } catch (e) {
        console.error('Connection failed:', e);
      }
    };
  }
}

// Auto-init on script load
initModal();

function getModal() {
  return web3Modal;
}

export { initModal, getModal, polygon };
