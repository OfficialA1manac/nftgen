import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ethers } from 'ethers';
import {
  loadArtifact, SETTINGS, constructorArgs, argsArray, parseRecipients, readPrivateKey,
  NETWORKS, TARGET_NETWORKS, getNetwork, explorerTokenUrl, pipelineGas, encodeConstructorArgs,
} from '../src/index.js';
import { parseEnv } from '../src/env.js';
import { parseArgs, pickNetwork } from '../src/cli.js';

const RECIPIENT = '0x78993B71051de91C2D2595BC3475F07748927dc0';

const manifest = {
  collection: { name: 'NaAnime Test', symbol: 'NAAN', maxSupply: 2, royaltyBps: 500, royaltyRecipient: RECIPIENT },
  provenanceHash: 'ab'.repeat(32),
  uris: { baseTokenURI: 'ipfs://cid/', contractURI: 'ipfs://cid/collection.json' },
};

test('artifact compiles for paris EVM and exposes the expected ABI', async () => {
  const art = await loadArtifact();
  assert.equal(SETTINGS.evmVersion, 'paris');
  assert.ok(art.bytecode.startsWith('0x') && art.bytecode.length > 1000);
  const names = new Set(art.abi.filter((f) => f.type === 'function').map((f) => f.name));
  for (const fn of ['airdrop', 'airdropEach', 'airdropBatch', 'freezeMetadata', 'setBaseURI', 'setContractURI', 'royaltyInfo', 'tokenURI', 'supportsInterface', 'provenanceHash', 'metadataFrozen', 'maxSupply', 'totalSupply', 'ownerOf']) {
    assert.ok(names.has(fn), `ABI missing ${fn}`);
  }
  const ctor = art.abi.find((f) => f.type === 'constructor');
  assert.equal(ctor.inputs.length, 9);
  const events = new Set(art.abi.filter((f) => f.type === 'event').map((f) => f.name));
  for (const ev of ['Transfer', 'MetadataFrozen', 'BaseURIUpdated', 'RoyaltyUpdated']) assert.ok(events.has(ev), ev);
});

test('constructorArgs maps the manifest and enforces the royalty recipient', () => {
  const a = constructorArgs(manifest);
  assert.equal(a.name, 'NaAnime Test');
  assert.equal(a.maxSupply, 2n);
  assert.equal(a.royaltyReceiver, RECIPIENT);
  assert.equal(a.provenanceHash, '0x' + 'ab'.repeat(32));
  assert.equal(a.uriSuffix, '.json');
  assert.equal(argsArray(a).length, 9);
  assert.throws(() => constructorArgs({ ...manifest, collection: { ...manifest.collection, royaltyRecipient: '' } }), /royalty recipient/);
  assert.throws(() => constructorArgs({ ...manifest, provenanceHash: 'nope' }), /provenance/);
  assert.equal(constructorArgs(manifest, { baseTokenURI: '' }).baseTokenURI, '');
});

test('constructor args ABI-encode against the real artifact', async () => {
  const art = await loadArtifact();
  const a = constructorArgs(manifest);
  const encoded = encodeConstructorArgs(art.abi, argsArray(a));
  assert.match(encoded, /^(0x)?[0-9a-f]+$/i);
  const iface = new ethers.Interface(art.abi);
  const decoded = iface.deploy.inputs.length;
  assert.equal(decoded, 9);
});

test('parseRecipients handles quantities, comments and bad rows', () => {
  const rows = parseRecipients(`# airdrop\n${RECIPIENT},2\n\n${RECIPIENT}   # one more\n`);
  assert.deepEqual(rows, [{ address: RECIPIENT, quantity: 2 }, { address: RECIPIENT, quantity: 1 }]);
  assert.throws(() => parseRecipients('0x123'), /not an address/);
  assert.throws(() => parseRecipients(`${RECIPIENT},0`), /positive integer/);
});

test('networks: three targets, Blockscout explorers, correct chain ids', () => {
  assert.deepEqual(TARGET_NETWORKS, ['coston2', 'songbird', 'flare']);
  assert.equal(NETWORKS.flare.chainId, 14);
  assert.equal(NETWORKS.songbird.chainId, 19);
  assert.equal(NETWORKS.coston2.chainId, 114);
  assert.ok(getNetwork('coston2').faucet);
  assert.equal(explorerTokenUrl('flare', '0xabc', 1), 'https://flare-explorer.flare.network/token/0xabc/instance/1');
  assert.throws(() => getNetwork('ethereum'), /Unknown network/);
});

test('private key normalisation and .env parsing', () => {
  const key = '11'.repeat(32);
  assert.equal(readPrivateKey({ PRIVATE_KEY: key }), '0x' + key);
  assert.equal(readPrivateKey({ DEPLOYER_KEY: '0x' + key }), '0x' + key);
  assert.throws(() => readPrivateKey({}), /PRIVATE_KEY is not set/);
  assert.throws(() => readPrivateKey({ PRIVATE_KEY: '0x1234' }), /32 bytes/);
  assert.deepEqual(parseEnv('# c\nA=1\nexport B="two words"\nC=x # trailing\n\nbad line\n'), { A: '1', B: 'two words', C: 'x' });
});

test('CLI arg parsing defaults to the testnet', () => {
  const args = parseArgs(['pos', '--network', 'flare', '--dry-run', '--to=0xabc']);
  assert.equal(args.flags.network, 'flare');
  assert.equal(args.flags['dry-run'], true);
  assert.equal(args.flags.to, '0xabc');
  assert.deepEqual(args.positional, ['pos']);
  assert.equal(pickNetwork(parseArgs([])), 'coston2');
  assert.equal(pickNetwork(parseArgs(['songbird'])), 'songbird');
  assert.throws(() => pickNetwork(parseArgs(['--network', 'polygon'])), /Unknown network/);
});

test('pipeline gas budget is sane without a network', async () => {
  const g = await pipelineGas({ tokens: 2, freeze: true });
  assert.ok(g.deploy > 1_000_000n && g.deploy < 6_000_000n, `deploy ${g.deploy}`);
  assert.ok(g.total > g.deploy);
  const noFreeze = await pipelineGas({ tokens: 2, freeze: false });
  assert.equal(noFreeze.freeze, 0n);
});
