import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  resolveCast, rollCollection, scoreCollection, renderSVG, rasterize, renderAnimatedGif,
  generateCollection, validateTokenMetadata, Registry,
} from '../src/index.js';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

test('renderSVG / rasterize / renderAnimatedGif produce real image bytes', () => {
  const [token] = rollCollection({ cast: resolveCast('Madoka Rensei'), count: 1, seedBase: 'r', animated: true });
  scoreCollection([token]);
  const svg = renderSVG(token, { t: 0, size: 128 });
  assert.ok(svg.startsWith('<svg'));
  const { png, width } = rasterize(svg, 128);
  assert.equal(width, 128);
  assert.ok(Buffer.from(png).subarray(0, 4).equals(PNG));
  const { gif } = renderAnimatedGif(token, { size: 64 });
  assert.equal(Buffer.from(gif).subarray(0, 6).toString('ascii'), 'GIF89a');
});

test('generateCollection writes a complete, valid collection and registers it', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'naanime-'));
  try {
    const db = join(dir, 'r.db');
    const res = await generateCollection({
      count: 2, characters: 'Itaru Kurogane,Madoka Rensei', animated: true,
      imageSize: 128, animationSize: 64, formats: { gif: true, svg: true, apng: false },
      outDir: dir, registryPath: db, collectionName: 'Spec', seed: 'spec-1',
      royaltyRecipient: '0x78993B71051de91C2D2595BC3475F07748927dc0',
    });
    assert.equal(res.summary.count, 2);
    assert.equal(res.summary.animated, 2);
    for (const f of ['manifest.json', 'provenance.json', 'rarity.json', 'collection.json', 'config.json', 'metadata/1.json', 'images/1.gif', 'images/1.svg', 'images/still/1.png']) {
      assert.ok(existsSync(join(res.dir, f)), f);
    }
    const meta = JSON.parse(readFileSync(join(res.dir, 'metadata/1.json'), 'utf8'));
    assert.equal(validateTokenMetadata(meta).length, 0);
    assert.equal(meta.still_image, 'ipfs://REPLACE_WITH_IMAGE_CID/still/1.png');
    const manifest = JSON.parse(readFileSync(join(res.dir, 'manifest.json'), 'utf8'));
    assert.equal(manifest.collection.maxSupply, 2);
    assert.match(manifest.provenanceHash, /^[0-9a-f]{64}$/);

    const reg = new Registry(db);
    assert.equal(reg.stats().tokens, 2);
    reg.close();

    // Same seed under another name: the registry's exclude set forces a re-roll,
    // so the second collection still gets globally unique DNA.
    await generateCollection({
      count: 2, characters: 'Itaru Kurogane,Madoka Rensei', animated: false, imageSize: 64,
      outDir: dir, registryPath: db, collectionName: 'Spec2', seed: 'spec-1',
    });
    const reg2 = new Registry(db);
    const s = reg2.stats();
    reg2.close();
    assert.equal(s.tokens, 4);
    assert.equal(s.uniqueDna, 4);
    assert.equal(s.uniqueImages, 4);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('licensed names are refused unless allowLicensed', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'naanime-'));
  try {
    await assert.rejects(
      generateCollection({ count: 1, characters: 'Itachi', outDir: dir, registry: false, imageSize: 64 }),
      /licensed/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
