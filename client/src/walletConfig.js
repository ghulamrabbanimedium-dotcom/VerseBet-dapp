import { createAppKit } from '@reown/appkit';
import { EthersAdapter } from '@reown/appkit-adapter-ethers';
import { polygon } from '@reown/appkit/networks';

let modal = null;
let projectId = '';

const metadata = {
  name: 'VerseBet',
  description: 'Elite Crypto Casino on Polygon',
  url: window.location.origin,
  icons: ['https://avatars.githubusercontent.com/u/37784886']
};

const themeVariables = {
  '--w3m-accent': '#00f2ff',
  '--w3m-color-mix': '#8b5cf6',
  '--w3m-color-mix-strength': 20,
  '--w3m-border-radius-master': '2px',
  '--w3m-font-family': 'Orbitron, Inter, sans-serif'
};

async function initModal() {
  if (modal) return modal;
  
  try {
    const response = await fetch('/api/config');
    const config = await response.json();
    projectId = config.reownProjectId;
    
    // Fallback project ID for testing if environment variable is missing
    const finalProjectId = projectId || '5d831ec9e37d9aca512a614cebc15bb8';
    console.log("Initializing AppKit with Project ID:", finalProjectId);
    
    modal = createAppKit({
      adapters: [new EthersAdapter()],
      networks: [polygon],
      defaultNetwork: polygon,
      metadata,
      projectId: finalProjectId,
      allowUnsupportedChain: true,
      themeMode: 'dark',
      themeVariables,
      features: {
        analytics: true,
        email: false,
        socials: false,
        onramp: false,
        swaps: false
      }
    });
    
    return modal;
  } catch (e) {
    console.error('Failed to initialize AppKit:', e);
    return null;
  }
}

export { initModal, polygon };
export { modal };
