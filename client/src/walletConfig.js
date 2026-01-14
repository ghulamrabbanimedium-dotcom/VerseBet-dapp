// Simple wallet connection using ethers.js and window.ethereum
// Works with MetaMask, Trust Wallet, Coinbase Wallet, etc.

let provider = null;
let signer = null;
let userAddress = null;

const polygon = {
  chainId: 137,
  name: 'Polygon',
  rpcUrl: 'https://polygon-rpc.com'
};

async function initModal() {
  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', setupWalletButton);
  } else {
    setupWalletButton();
  }
  
  // Check if already connected
  if (window.ethereum && window.ethereum.selectedAddress) {
    try {
      provider = new ethers.providers.Web3Provider(window.ethereum);
      signer = provider.getSigner();
      userAddress = window.ethereum.selectedAddress;
      updateButtonState(userAddress);
    } catch (e) {
      console.log("Auto-reconnect skipped");
    }
  }
  
  return true;
}

function setupWalletButton() {
  const btn = document.getElementById('walletConnectBtn');
  if (btn) {
    btn.onclick = connectWallet;
  }
}

async function connectWallet() {
  const btn = document.getElementById('walletConnectBtn');
  
  if (typeof window.ethereum === 'undefined') {
    alert('Please install MetaMask or another Web3 wallet!\n\nDownload: https://metamask.io/download/');
    window.open('https://metamask.io/download/', '_blank');
    return null;
  }
  
  try {
    // Request account access
    const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
    
    if (accounts.length > 0) {
      userAddress = accounts[0];
      provider = new ethers.providers.Web3Provider(window.ethereum);
      signer = provider.getSigner();
      
      updateButtonState(userAddress);
      
      // Switch to Polygon if not already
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
      
      // Refresh balance
      if (window.updateBalance) window.updateBalance();
      
      // Listen for account changes
      window.ethereum.on('accountsChanged', (accounts) => {
        if (accounts.length > 0) {
          userAddress = accounts[0];
          updateButtonState(userAddress);
          if (window.updateBalance) window.updateBalance();
        } else {
          disconnectWallet();
        }
      });
      
      // Listen for chain changes
      window.ethereum.on('chainChanged', () => {
        window.location.reload();
      });
      
      return { provider, signer, address: userAddress };
    }
  } catch (error) {
    console.error('Connection failed:', error);
    if (error.code === 4001) {
      console.log('User rejected connection');
    }
  }
  
  return null;
}

function disconnectWallet() {
  const btn = document.getElementById('walletConnectBtn');
  provider = null;
  signer = null;
  userAddress = null;
  
  if (btn) {
    btn.innerText = "Connect Wallet";
    btn.classList.remove('connected');
  }
}

function updateButtonState(address) {
  const btn = document.getElementById('walletConnectBtn');
  if (btn && address) {
    btn.innerText = address.substring(0, 6) + '...' + address.substring(38);
    btn.classList.add('connected');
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

function getModal() {
  return null;
}

// Auto-init on script load
initModal();

// Export for module usage
export { initModal, connectWallet, disconnectWallet, getAddress, getSigner, getProvider, getModal, polygon };
