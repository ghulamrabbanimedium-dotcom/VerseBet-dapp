import { EthereumProvider } from '@walletconnect/ethereum-provider';

let provider = null;
let signer = null;
let userAddress = null;
let walletConnectProvider = null;

const POLYGON_CHAIN_ID = 137;
const PROJECT_ID = '5d831ec9e37d9aca512a614cebc15bb8';

async function initModal() {
  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', setupWalletButton);
  } else {
    setupWalletButton();
  }
  
  // Don't auto-connect - let user manually connect to avoid MetaMask popups
  // Just check if already connected without triggering any MetaMask calls
  try {
    if (window.ethereum && window.ethereum.selectedAddress) {
      provider = new ethers.providers.Web3Provider(window.ethereum);
      signer = provider.getSigner();
      userAddress = window.ethereum.selectedAddress;
      updateButtonState(userAddress);
    }
  } catch (e) {
    console.log("Auto-reconnect skipped:", e.message);
  }
  
  return true;
}

function setupWalletButton() {
  const btn = document.getElementById('walletConnectBtn');
  if (btn) {
    btn.onclick = showWalletOptions;
  }
}

function updateButtonState(address) {
  const btn = document.getElementById('walletConnectBtn');
  if (btn && address) {
    btn.innerText = address.substring(0, 6) + '...' + address.substring(38);
    btn.classList.add('connected');
  }
}

function showWalletOptions() {
  console.log("Wallet options requested");
}

async function connectMetaMask() {
  if (typeof window.ethereum === 'undefined') {
    alert('MetaMask not installed! Please install it.');
    window.open('https://metamask.io/download/', '_blank');
    return null;
  }
  
  try {
    const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
    
    if (accounts.length > 0) {
      userAddress = accounts[0];
      provider = new ethers.providers.Web3Provider(window.ethereum);
      signer = provider.getSigner();
      
      try {
        await window.ethereum.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: '0x89' }]
        });
      } catch (switchError) {
        if (switchError.code === 4902) {
          await window.ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [{
              chainId: '0x89',
              chainName: 'Polygon Mainnet',
              nativeCurrency: { name: 'MATIC', symbol: 'MATIC', decimals: 18 },
              rpcUrls: ['https://polygon-rpc.com'],
              blockExplorerUrls: ['https://polygonscan.com']
            }]
          });
        }
      }
      
      window.ethereum.on('accountsChanged', (accounts) => {
        if (accounts.length > 0) {
          userAddress = accounts[0];
          updateButtonState(userAddress);
          if (window.updateBalance) window.updateBalance();
        } else {
          disconnectWallet();
        }
      });
      
      window.ethereum.on('chainChanged', () => {
        window.location.reload();
      });
      
      return { provider, signer, address: userAddress };
    }
  } catch (error) {
    console.error('MetaMask connection failed:', error);
    throw error;
  }
  
  return null;
}

async function connectWalletConnect() {
  try {
    walletConnectProvider = await EthereumProvider.init({
      projectId: PROJECT_ID,
      chains: [POLYGON_CHAIN_ID],
      showQrModal: true,
      optionalMethods: ['eth_sendTransaction', 'personal_sign', 'eth_signTypedData_v4'],
      rpcMap: {
        137: 'https://polygon-rpc.com'
      }
    });
    
    await walletConnectProvider.connect();
    
    const accounts = walletConnectProvider.accounts;
    if (accounts.length > 0) {
      userAddress = accounts[0];
      provider = new ethers.providers.Web3Provider(walletConnectProvider);
      signer = provider.getSigner();
      
      walletConnectProvider.on('accountsChanged', (accounts) => {
        if (accounts.length > 0) {
          userAddress = accounts[0];
          updateButtonState(userAddress);
          if (window.updateBalance) window.updateBalance();
        } else {
          disconnectWallet();
        }
      });
      
      walletConnectProvider.on('disconnect', () => {
        disconnectWallet();
      });
      
      return { provider, signer, address: userAddress };
    }
  } catch (error) {
    console.error('WalletConnect failed:', error);
    throw error;
  }
  
  return null;
}

function disconnectWallet() {
  if (walletConnectProvider) {
    try {
      walletConnectProvider.disconnect();
    } catch (e) {}
    walletConnectProvider = null;
  }
  
  provider = null;
  signer = null;
  userAddress = null;
  
  const btn = document.getElementById('walletConnectBtn');
  if (btn) {
    btn.innerText = "Connect Wallet";
    btn.classList.remove('connected');
  }
}

function getAddress() {
  return userAddress;
}

function getSigner() {
  return signer;
}

function getProvider() {
  return provider;
}

function getWalletConnectProvider() {
  return walletConnectProvider;
}

initModal();

window.walletModule = {
  connectMetaMask,
  connectWalletConnect,
  disconnectWallet,
  getAddress,
  getSigner,
  getProvider,
  getWalletConnectProvider
};

export { 
  initModal, 
  connectMetaMask, 
  connectWalletConnect, 
  disconnectWallet, 
  getAddress, 
  getSigner, 
  getProvider, 
  getWalletConnectProvider 
};
