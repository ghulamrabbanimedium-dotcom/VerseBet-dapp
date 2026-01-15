// Polyfill check at module start
if (typeof window.global === 'undefined') window.global = window;
if (typeof window.Buffer === 'undefined' && window.buffer) window.Buffer = window.buffer.Buffer;

import { ethers } from 'ethers';
import Web3Modal from 'web3modal';
import WalletConnectProvider from '@walletconnect/web3-provider';

let web3Modal = null;
let provider = null;
let ethersProvider = null;
let signer = null;

async function initWeb3Modal() {
  if (web3Modal) return web3Modal;

  try {
    const response = await fetch('/api/config');
    const config = await response.json();
    const projectId = config.reownProjectId;

    const providerOptions = {
      walletconnect: {
        package: WalletConnectProvider,
        options: {
          rpc: {
            137: "https://polygon-rpc.com"
          },
          network: "polygon",
          infuraId: "empty", // Web3Modal v1 expects this but we use rpc
          projectId: projectId,
          qrcodeModalOptions: {
            mobileLinks: [
              "metamask",
              "trust",
              "rainbow",
              "argent",
              "imtoken",
              "pillar"
            ]
          }
        }
      }
    };

    web3Modal = new Web3Modal({
      network: "polygon",
      cacheProvider: false,
      providerOptions,
      theme: "dark"
    });

    return web3Modal;
  } catch (error) {
    console.error('Web3Modal initialization error:', error);
    throw error;
  }
}

async function connectWallet() {
  try {
    const modal = await initWeb3Modal();
    const instance = await modal.connect();
    
    provider = instance;
    ethersProvider = new ethers.providers.Web3Provider(instance);
    signer = ethersProvider.getSigner();
    
    const accounts = await ethersProvider.listAccounts();
    const address = accounts[0];
    
    setupProviderListeners(instance);
    updateWalletState(address);
    
    // Sync with index.html globals
    window.provider = ethersProvider;
    window.signer = signer;
    
    return address;
  } catch (error) {
    console.error('Connection error:', error);
    throw error;
  }
}

function setupProviderListeners(instance) {
  if (!instance.on) return;

  instance.on("accountsChanged", (accounts) => {
    if (accounts.length > 0) {
      updateWalletState(accounts[0]);
    } else {
      disconnectWallet();
    }
  });

  instance.on("chainChanged", (chainId) => {
    if (parseInt(chainId) !== 137) {
      alert("Please switch to Polygon network");
    }
  });

  instance.on("disconnect", () => {
    disconnectWallet();
  });
}

function updateWalletState(address) {
  window.userWalletAddress = address;
  const btn = document.getElementById('connectBtn');
  if (btn) {
    btn.innerText = address.substring(0, 6) + '...' + address.substring(38);
    btn.classList.add('connected');
  }
  if (window.refreshBalance) window.refreshBalance();
}

async function disconnectWallet() {
  if (web3Modal) {
    await web3Modal.clearCachedProvider();
  }
  if (provider && provider.disconnect) {
    await provider.disconnect();
  }
  window.userWalletAddress = null;
  const btn = document.getElementById('connectBtn');
  if (btn) {
    btn.innerText = 'Connect Wallet';
    btn.classList.remove('connected');
  }
}

export { connectWallet, disconnectWallet, initWeb3Modal };
