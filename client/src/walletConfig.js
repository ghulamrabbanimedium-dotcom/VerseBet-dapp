// Wallet state
let provider = null;
let signer = null;
let userAddress = null;

const polygon = {
  chainId: 137,
  name: 'Polygon'
};

async function initModal() {
  if (typeof window.ethereum !== 'undefined') {
    try {
      provider = new ethers.providers.Web3Provider(window.ethereum);
      
      // Handle DOM-dependent logic
      if (document.readyState === 'loading') {
        window.addEventListener('DOMContentLoaded', setupWalletButton);
      } else {
        setupWalletButton();
      }
      
      return true;
    } catch (e) {
      console.error('Failed to initialize provider:', e);
      return false;
    }
  }
  return false;
}

function setupWalletButton() {
  const btn = document.getElementById('walletConnectBtn');
  if (btn) {
    btn.onclick = async () => {
      if (!provider) {
        alert('Please install MetaMask!');
        return;
      }
      
      try {
        await provider.send("eth_requestAccounts", []);
        signer = provider.getSigner();
        userAddress = await signer.getAddress();
        
        btn.innerText = userAddress.substring(0, 6) + '...' + userAddress.substring(38);
        btn.classList.add('connected');
        
        // Refresh balance
        if (window.updateBalance) window.updateBalance();
      } catch (e) {
        console.error('User rejected connection');
      }
    };
  }
}

// Auto-init on script load
initModal();

function getModal() {
  // Mock modal interface for compatibility
  return {
    open: () => setupWalletButton()
  };
}

export { initModal, getModal, polygon };
