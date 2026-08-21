// Flare-family network definitions.
//
// All three targets are EVM chains run by Flare Networks. Coston2 is the
// testnet for Flare; Coston is the testnet for Songbird. Explorers are
// Blockscout instances, which matters for contract verification - the API
// shape is Blockscout's, not Etherscan's.

export const NETWORKS = {
  flare: {
    key: 'flare',
    name: 'Flare Mainnet',
    chainId: 14,
    currency: { name: 'Flare', symbol: 'FLR', decimals: 18 },
    rpc: [
      'https://flare-api.flare.network/ext/C/rpc',
      'https://rpc.ftso.au/flare',
      'https://flare.rpc.thirdweb.com',
    ],
    explorer: 'https://flare-explorer.flare.network',
    explorerApi: 'https://flare-explorer.flare.network/api',
    testnet: false,
    faucet: null,
  },
  songbird: {
    key: 'songbird',
    name: 'Songbird Canary Network',
    chainId: 19,
    currency: { name: 'Songbird', symbol: 'SGB', decimals: 18 },
    rpc: [
      'https://songbird-api.flare.network/ext/C/rpc',
      'https://rpc.ftso.au/songbird',
    ],
    explorer: 'https://songbird-explorer.flare.network',
    explorerApi: 'https://songbird-explorer.flare.network/api',
    testnet: false,
    faucet: null,
  },
  coston2: {
    key: 'coston2',
    name: 'Coston2 (Flare Testnet)',
    chainId: 114,
    currency: { name: 'Coston2 Flare', symbol: 'C2FLR', decimals: 18 },
    rpc: [
      'https://coston2-api.flare.network/ext/C/rpc',
    ],
    explorer: 'https://coston2-explorer.flare.network',
    explorerApi: 'https://coston2-explorer.flare.network/api',
    testnet: true,
    faucet: 'https://faucet.flare.network/coston2',
  },
  coston: {
    key: 'coston',
    name: 'Coston (Songbird Testnet)',
    chainId: 16,
    currency: { name: 'Coston Flare', symbol: 'CFLR', decimals: 18 },
    rpc: [
      'https://coston-api.flare.network/ext/C/rpc',
    ],
    explorer: 'https://coston-explorer.flare.network',
    explorerApi: 'https://coston-explorer.flare.network/api',
    testnet: true,
    faucet: 'https://faucet.flare.network/coston',
  },
};

export const NETWORK_KEYS = Object.keys(NETWORKS);

/** The three the project targets by default. */
export const TARGET_NETWORKS = ['coston2', 'songbird', 'flare'];

export function getNetwork(key) {
  const n = NETWORKS[String(key ?? '').toLowerCase()];
  if (!n) throw new Error(`Unknown network "${key}". Known: ${NETWORK_KEYS.join(', ')}`);
  return n;
}

export function explorerAddressUrl(key, address) {
  return `${getNetwork(key).explorer}/address/${address}`;
}

export function explorerTxUrl(key, hash) {
  return `${getNetwork(key).explorer}/tx/${hash}`;
}

export function explorerTokenUrl(key, address, tokenId) {
  const base = `${getNetwork(key).explorer}/token/${address}`;
  return tokenId === undefined ? base : `${base}/instance/${tokenId}`;
}
