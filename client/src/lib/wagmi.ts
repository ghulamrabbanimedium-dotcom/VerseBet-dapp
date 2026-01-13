import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import { polygon } from 'wagmi/chains';

export const config = getDefaultConfig({
  appName: 'VerseBet',
  projectId: '5d831ec9e37d9aca512a614cebc15bb8',
  chains: [polygon],
  ssr: false,
});
