import { ethers } from 'ethers';
import EthereumProvider from '@walletconnect/ethereum-provider';

let provider = null;
let ethersProvider = null;
let signer = null;

async function initWalletConnect() {
  if (provider) return provider;

  try {
    const response = await fetch('/api/config');
    const config = await response.json();
    const projectId = config.reownProjectId;

    if (!projectId) {
      throw new Error('Project ID not found');
    }

    provider = await EthereumProvider.init({
      projectId,
      showQrModal: true,
      chains: [137], // Polygon
      optionalChains: [137],
      methods: ["eth_sendTransaction", "personal_sign", "eth_accounts", "eth_requestAccounts"],
      optionalMethods: ["wallet_switchEthereumChain", "wallet_addEthereumChain"],
      events: ["chainChanged", "accountsChanged"],
      metadata: {
        name: 'VerseBet',
        description: 'Elite Crypto Casino on Polygon',
        url: window.location.origin,
        icons: ['https://avatars.githubusercontent.com/u/37784886']
      }
    });

    setupProviderListeners();
    return provider;
  } catch (error) {
    console.error('WalletConnect initialization error:', error);
    throw error;
  }
}

function setupProviderListeners() {
  if (!provider) return;

  provider.on("accountsChanged", (accounts) => {
    console.log("Accounts changed:", accounts);
    if (accounts.length > 0) {
      updateWalletState(accounts[0]);
    } else {
      disconnectWallet();
    }
  });

  provider.on("chainChanged", (chainId) => {
    console.log("Chain changed:", chainId);
    if (parseInt(chainId) !== 137) {
      alert("Please switch to Polygon network");
    }
  });

  provider.on("disconnect", () => {
    disconnectWallet();
  });
}

async function connectWallet() {
  // Try injected provider (MetaMask) first
  if (typeof window.ethereum !== 'undefined') {
    try {
      // Check if it's already connected or request accounts
      const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
      if (accounts && accounts.length > 0) {
        ethersProvider = new ethers.providers.Web3Provider(window.ethereum);
        signer = ethersProvider.getSigner();
        updateWalletState(accounts[0]);
        return accounts[0];
      }
    } catch (error) {
      console.error('Injected provider connection error:', error);
      // If user rejected or error, we might still want to try WalletConnect
      if (error.code === 4001) {
        throw error; // User rejected
      }
    }
  }

  // Fallback to WalletConnect
  try {
    await initWalletConnect();
    // Ensure we reset the provider session if needed
    if (provider.session) {
       await provider.disconnect();
    }
    const accounts = await provider.connect();
    if (accounts && accounts.length > 0) {
      ethersProvider = new ethers.providers.Web3Provider(provider);
      signer = ethersProvider.getSigner();
      updateWalletState(accounts[0]);
      return accounts[0];
    }
  } catch (error) {
    console.error('WalletConnect connection error:', error);
    throw error;
  }
}

function updateWalletState(address) {
  window.userWalletAddress = address;
  const btn = document.getElementById('connectBtn');
  if (btn) {
    btn.innerText = address.substring(0, 6) + '...' + address.substring(38);
    btn.classList.add('connected');
  }
  // Trigger balance refresh or other logic in index.html
  if (window.refreshBalance) window.refreshBalance();
}

function disconnectWallet() {
  window.userWalletAddress = null;
  const btn = document.getElementById('connectBtn');
  if (btn) {
    btn.innerText = 'Connect Wallet';
    btn.classList.remove('connected');
  }
}

export { connectWallet, disconnectWallet, initWalletConnect };
