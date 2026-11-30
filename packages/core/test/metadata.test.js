import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveCast, rollCollection, scoreCollection, buildTokenMetadata, validateTokenMetadata,
  buildContractMetadata, buildProvenance,
} from '../src/index.js';

function sample({ animated = true, count = 2, seed = 't' } = {}) {
  const cast = resolveCast('Itaru Kurogane,Madoka Rensei');
  const tokens = rollCollection({ cast, count, seedBase: seed, animated });
  scoreCollection(tokens);
  return tokens;
}

const cfg = (extra = {}) => ({
  tokenId: 1, collectionName: 'Test', symbol: 'TST', externalUrl: 'https://example.com',
  imageUri: 'ipfs://cid/1.gif', animationUri: 'ipfs://cid/1.gif', stillUri: 'ipfs://cid/still/1.png',
  generation: 1, quality: 'max', imageSize: 2048, animationSize: 1024, count: 2, ...extra,
});

test('token metadata follows ERC-721 + OpenSea schema and validates', () => {
  const [token] = sample();
  const { metadata, rejectedFields } = buildTokenMetadata(token, cfg());
  assert.equal(rejectedFields.length, 0);
  assert.equal(validateTokenMetadata(metadata).length, 0);
  for (const key of ['name', 'description', 'image', 'attributes', 'animation_url', 'external_url', 'background_color']) {
    assert.ok(key in metadata, `missing ${key}`);
  }
  assert.match(metadata.background_color, /^[0-9A-F]{6}$/);
  const types = metadata.attributes.map((a) => a.trait_type);
  for (const t of ['Character', 'Element', 'Animated', 'Rarity Tier', 'Generation']) assert.ok(types.includes(t), t);
  for (const a of metadata.attributes) {
    if (a.display_type === 'number') assert.equal(typeof a.value, 'number');
  }
  assert.equal(metadata.naanime.quality, 'max');
  assert.equal(metadata.naanime.animated, true);
  assert.ok(metadata.naanime.dna.includes('char=itaru-kurogane'));
});

test('static tokens have no animation_url', () => {
  const [token] = sample({ animated: false });
  const { metadata } = buildTokenMetadata(token, cfg({ animationUri: undefined, stillUri: undefined, imageUri: 'ipfs://cid/1.png' }));
  assert.equal(metadata.animation_url, undefined);
  assert.equal(validateTokenMetadata(metadata).length, 0);
});

test('extra fields are merged but can never clobber reserved keys', () => {
  const [token] = sample();
  const { metadata, rejectedFields } = buildTokenMetadata(token, cfg({
    extraFields: { network: 'flare', image: 'evil', attributes: [], name: 'nope' },
    extraAttributes: [{ trait_type: 'Network', value: 'Flare' }, { display_type: 'number', trait_type: 'Edition Size', value: 2 }],
  }));
  assert.equal(metadata.network, 'flare');
  assert.equal(metadata.image, 'ipfs://cid/1.gif');
  assert.ok(rejectedFields.includes('image'));
  assert.ok(metadata.attributes.some((a) => a.trait_type === 'Network' && a.value === 'Flare'));
  assert.equal(validateTokenMetadata(metadata).length, 0);
});

test('validateTokenMetadata flags bad URIs and colours', () => {
  const errors = validateTokenMetadata({ name: 'x', description: 'y', image: 'ftp://nope', background_color: '#fff', attributes: [] });
  assert.ok(errors.length >= 2);
});

test('contract metadata + provenance hash are deterministic', () => {
  const tokens = sample();
  const hashes = ['a'.repeat(64), 'b'.repeat(64)];
  const p1 = buildProvenance({ tokens, imageHashes: hashes, seedBase: 't', config: {} });
  const p2 = buildProvenance({ tokens, imageHashes: hashes, seedBase: 't', config: {} });
  assert.equal(p1.concatenatedHash, p2.concatenatedHash);
  assert.match(p1.concatenatedHash, /^[0-9a-f]{64}$/);
  const cm = buildContractMetadata({
    collectionName: 'Test', description: 'd', collectionImageUri: 'ipfs://c/1.gif', bannerUri: 'ipfs://c/1.gif',
    externalUrl: 'https://example.com', royaltyBps: 500, royaltyRecipient: '0x78993B71051de91C2D2595BC3475F07748927dc0',
  });
  assert.equal(cm.seller_fee_basis_points, 500);
  assert.equal(cm.fee_recipient, '0x78993B71051de91C2D2595BC3475F07748927dc0');
});

test('publicUriProblems catches URIs no wallet can load', async () => {
  const { publicUriProblems } = await import('../src/index.js');
  assert.equal(publicUriProblems({ image: 'https://u.github.io/r/sets/x/1.gif', animation_url: 'ipfs://cid/1.gif' }).length, 0);
  assert.equal(publicUriProblems({ image: 'http://127.0.0.1:4600/sets/x/1.gif' }).length, 1);
  assert.equal(publicUriProblems({ image: 'http://localhost:4600/1.gif', still_image: 'http://192.168.1.5/1.png' }).length, 2);
  assert.equal(publicUriProblems({ image: 'ipfs://REPLACE_WITH_IMAGE_CID/1.gif' }).length, 1);
});
