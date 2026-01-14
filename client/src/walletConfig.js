import { createAppKit } from '@reown/appkit';
import { EthersAdapter } from '@reown/appkit-adapter-ethers';
import { polygon } from '@reown/appkit/networks';

// AppKit state
let modal = null;
let isInitializing = false;
let initPromise = null;

// Initialization function
async function initModal() {
  if (modal) return modal;
  if (isInitializing && initPromise) return initPromise;
  
  isInitializing = true;
  initPromise = (async () => {
    try {
      let projectId = '5d831ec9e37d9aca512a614cebc15bb8';
      try {
        const response = await fetch('/api/config');
        if (response.ok) {
          const config = await response.json();
          if (config.reownProjectId) projectId = config.reownProjectId;
        }
      } catch (e) {}

      modal = createAppKit({
        adapters: [new EthersAdapter()],
        networks: [polygon],
        defaultNetwork: polygon,
        metadata,
        projectId,
        allowUnsupportedChain: true,
        themeMode: 'dark',
        themeVariables,
        features: { analytics: true, email: false, socials: false, onramp: false, swaps: false }
      });

      // Handle DOM-dependent logic
      if (document.readyState === 'loading') {
        window.addEventListener('DOMContentLoaded', setupWalletButton);
      } else {
        setupWalletButton();
      }

      return modal;
    } catch (e) {
      isInitializing = false;
      return null;
    }
  })();
  
  return initPromise;
}

function setupWalletButton() {
  const btn = document.getElementById('walletConnectBtn');
  if (btn) {
    btn.onclick = async () => {
      const m = await initModal();
      if (m) m.open();
    };
  }
}

// Auto-init on script load
initModal();

function getModal() {
  return modal;
}

export { initModal, getModal, polygon };
