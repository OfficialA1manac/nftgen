// Build apps/launch/dist/index.html: the wallet-connect launch page, fully self-contained
// (ethers, the compiled NaAnime contract, network list and release plan are inlined).
//   node apps/launch/build.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const { NETWORKS } = await import(join(root, 'contracts/src/networks.js'));

const art = JSON.parse(readFileSync(join(root, 'contracts/build/NaAnime.json'), 'utf8'));
const ethersUmd = readFileSync(join(root, 'node_modules/ethers/dist/ethers.umd.min.js'), 'utf8');
const release = JSON.parse(readFileSync(join(root, 'collections/naanime/release.json'), 'utf8'));
const nets = ['coston2', 'flare'].map(k => {
  const n = NETWORKS[k];
  return { key: k, name: n.name, chainId: n.chainId, currency: n.currency, rpc: n.rpc.slice(0, 1), explorer: n.explorer };
});
const safe = s => s.replace(/<\/script/gi, '<\\/script');
const html = readFileSync(join(root, 'apps/launch/launch.html'), 'utf8')
  .replace('/*__ETHERS__*/', () => safe(ethersUmd))
  .replace('/*__ARTIFACT__*/', () => safe(JSON.stringify({ abi: art.abi, bytecode: art.bytecode })))
  .replace('/*__NETWORKS__*/', () => JSON.stringify(nets))
  .replace('/*__RELEASE__*/', () => safe(JSON.stringify(release)));
mkdirSync(join(root, 'apps/launch/dist'), { recursive: true });
writeFileSync(join(root, 'apps/launch/dist/index.html'), html);
console.log(`apps/launch/dist/index.html  ${(html.length / 1e6).toFixed(2)} MB  bytecode ${(art.bytecode.length - 2) / 2} bytes`);
