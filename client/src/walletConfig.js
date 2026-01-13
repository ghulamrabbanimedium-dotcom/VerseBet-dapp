// Custom Ethers.js Wallet Connection Utility
const polygon = {
    chainId: 137,
    name: 'Polygon',
    rpcUrl: 'https://polygon-rpc.com',
    explorerUrl: 'https://polygonscan.com',
    currency: 'MATIC'
};

let provider = null;
let signer = null;
let userAddress = null;

async function initModal() {
    // This is now a simplified initialization for our custom logic
    console.log("Custom Wallet UI initialized");
    return {
        open: async () => {
            const modal = document.getElementById('customWalletModal');
            if (modal) modal.style.display = 'flex';
        }
    };
}

async function connectWallet() {
    if (!window.ethereum) {
        alert("Please install MetaMask or another Web3 wallet.");
        return null;
    }

    try {
        provider = new ethers.providers.Web3Provider(window.ethereum);
        
        // Request account access
        const accounts = await provider.send("eth_requestAccounts", []);
        userAddress = accounts[0];
        signer = provider.getSigner();

        // Check if on Polygon
        const network = await provider.getNetwork();
        if (network.chainId !== 137) {
            try {
                await window.ethereum.request({
                    method: 'wallet_switchEthereumChain',
                    params: [{ chainId: '0x89' }], // 137 in hex
                });
            } catch (switchError) {
                // This error code indicates that the chain has not been added to MetaMask.
                if (switchError.code === 4902) {
                    await window.ethereum.request({
                        method: 'wallet_addEthereumChain',
                        params: [{
                            chainId: '0x89',
                            chainName: 'Polygon Mainnet',
                            rpcUrls: ['https://polygon-rpc.com'],
                            nativeCurrency: { name: 'MATIC', symbol: 'MATIC', decimals: 18 },
                            blockExplorerUrls: ['https://polygonscan.com']
                        }]
                    });
                }
            }
        }

        console.log("Connected to", userAddress);
        
        // Dispatch custom event for UI updates
        window.dispatchEvent(new CustomEvent('walletConnected', { detail: { address: userAddress } }));
        
        return { address: userAddress, signer };
    } catch (error) {
        console.error("Wallet connection failed:", error);
        return null;
    }
}

function getModal() {
    return {
        open: async () => {
            const modal = document.getElementById('customWalletModal');
            if (modal) modal.style.display = 'flex';
        }
    };
}

export { initModal, getModal, connectWallet, polygon };
