import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Registry, DuplicateTokenError } from '../src/index.js';

const tok = (i, over = {}) => ({
  tokenId: i, name: `T #${i}`, characterId: 'itaru-kurogane', characterName: 'Itaru Kurogane', element: 'void',
  dna: `dna-${i}`, dnaHash: 1000 + i, imageSha256: `img-${i}`, animated: true, rarityTier: 'Common',
  rarityRank: i, rarityScore: 1, imageFile: `${i}.gif`, metadataFile: `${i}.json`, ...over,
});

test('registry records collections, tokens, deployments and mints', () => {
  const reg = new Registry(':memory:');
  reg.recordCollection({ slug: 'c1', name: 'C1', seed: 's', cast: ['A'], count: 2, animated: true });
  assert.equal(reg.recordTokens('c1', [tok(1), tok(2)]), 2);

  reg.recordDeployment({ network: 'coston2', chainId: 114, collectionSlug: 'c1', contract: '0x' + '1'.repeat(40), txHash: '0xabc' });
  reg.recordMints({ network: 'coston2', chainId: 114, contract: '0x' + '1'.repeat(40), collectionSlug: 'c1', fromTokenId: 1, quantity: 2, recipient: '0x' + '2'.repeat(40), txHash: '0xdef', tokenURIBase: 'ipfs://m/', explorerBase: 'https://x/token/0x1' });
  reg.updateDeployment('coston2', { verified: true, frozen: true, baseTokenURI: 'ipfs://m/' });

  const s = reg.stats();
  assert.equal(s.tokens, 2);
  assert.equal(s.minted, 2);
  assert.equal(s.uniqueDna, 2);
  const rows = reg.listTokens({ network: 'coston2' });
  assert.equal(rows.length, 2);
  assert.equal(rows[0].status, 'minted');
  assert.equal(rows[0].tokenURI, 'ipfs://m/1.json');
  assert.equal(reg.getDeployment('coston2').frozen, true);
  assert.equal(reg.listTokens({ collectionSlug: 'c1' }).length, 2);
  assert.ok(reg.exportCsv().split('\n').length === 3);
  assert.throws(() => reg.forgetCollection('c1'), /minted/);
  reg.close();
});

test('duplicate DNA, hash or image hash is rejected atomically', () => {
  const reg = new Registry(':memory:');
  reg.recordCollection({ slug: 'c1', name: 'C1', seed: 's', cast: [], count: 1, animated: false });
  reg.recordTokens('c1', [tok(1)]);
  reg.recordCollection({ slug: 'c2', name: 'C2', seed: 's2', cast: [], count: 2, animated: false });

  assert.throws(() => reg.recordTokens('c2', [tok(5), tok(6, { dna: 'dna-1' })]), DuplicateTokenError);
  assert.equal(reg.listTokens({ collectionSlug: 'c2' }).length, 0, 'batch rolled back');
  assert.throws(() => reg.recordTokens('c2', [tok(7, { dnaHash: 1001 })]), /dnaHash/);
  assert.throws(() => reg.recordTokens('c2', [tok(8, { imageSha256: 'img-1' })]), /imageSha256/);
  // Within one batch too.
  assert.throws(() => reg.recordTokens('c2', [tok(9), tok(10, { dna: 'dna-9' })]), DuplicateTokenError);

  const known = reg.knownDnaHashes();
  assert.ok(known.has('dna-1') && known.has('1001'));
  reg.close();
});

test('forgetting an unminted collection frees its DNA', () => {
  const reg = new Registry(':memory:');
  reg.recordCollection({ slug: 'c1', name: 'C1', seed: 's', cast: [], count: 1, animated: false });
  reg.recordTokens('c1', [tok(1)]);
  reg.forgetCollection('c1');
  reg.recordCollection({ slug: 'c2', name: 'C2', seed: 's', cast: [], count: 1, animated: false });
  reg.recordTokens('c2', [tok(1)]);
  assert.equal(reg.stats().tokens, 1);
  reg.close();
});
