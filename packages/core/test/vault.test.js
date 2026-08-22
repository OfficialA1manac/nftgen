import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Vault, setIdOf, relinkAnyMetadata, pin, sha256 } from '../src/index.js';
import { relinkObject } from '../src/vault/relink.js';

function fakeCollection(root) {
  // Any NFT collection: not NaAnime - different field names, nested files, 1155-style properties.
  mkdirSync(join(root, 'images', 'thumbs'), { recursive: true });
  mkdirSync(join(root, 'metadata'), { recursive: true });
  writeFileSync(join(root, 'images', '1.png'), Buffer.from('PNG-ONE'));
  writeFileSync(join(root, 'images', '2.mp4'), Buffer.from('MP4-TWO'));
  writeFileSync(join(root, 'images', 'thumbs', '2.png'), Buffer.from('THUMB-TWO'));
  writeFileSync(join(root, 'metadata', '1.json'), JSON.stringify({ name: 'A', image: 'ipfs://QmOld/1.png', attributes: [] }));
  writeFileSync(join(root, 'metadata', '2.json'), JSON.stringify({
    name: 'B', image: 'https://gateway.example/ipfs/QmOld/thumbs/2.png', animation_url: 'ipfs://QmOld/2.mp4',
    properties: { files: [{ uri: '2.mp4', type: 'video/mp4' }] },
  }));
}

test('vault stores any directory content-addressed and is idempotent', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'vault-'));
  try {
    const root = join(tmp, 'col');
    fakeCollection(root);
    const vault = await new Vault(join(tmp, 'vault'), { publicUrl: 'https://example.github.io/repo' }).load();
    const a = await vault.addDirectory(join(root, 'images'), { name: 'imgs' });
    const b = await vault.addDirectory(join(root, 'images'));
    assert.equal(a.setId, b.setId);
    assert.equal(a.files, 3);
    assert.equal(b.added, 0);
    assert.equal(a.url, `https://example.github.io/repo/sets/${a.setId}/`);
    assert.ok(existsSync(join(tmp, 'vault', 'objects', `${sha256(Buffer.from('PNG-ONE'))}.png`)));
    assert.ok(existsSync(join(tmp, 'vault', 'sets', a.setId, 'thumbs', '2.png')));

    const hit = await vault.readSetFile(a.setId, 'thumbs/2.png');
    assert.equal(hit.buffer.toString(), 'THUMB-TWO');
    assert.equal(hit.mime, 'image/png');
    assert.equal(await vault.readSetFile(a.setId, '../../index.json'), null);
    assert.equal((await vault.verify()).bad.length, 0);

    // Tampering is detected.
    writeFileSync(join(tmp, 'vault', 'sets', a.setId, '1.png'), 'EVIL');
    assert.ok((await vault.verify()).bad.some((x) => x.file === '1.png'));
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('setId changes when any byte changes', () => {
  const x = setIdOf([{ rel: 'a', hash: '1' }, { rel: 'b', hash: '2' }]);
  assert.equal(x, setIdOf([{ rel: 'b', hash: '2' }, { rel: 'a', hash: '1' }]));
  assert.notEqual(x, setIdOf([{ rel: 'a', hash: '1' }, { rel: 'b', hash: '3' }]));
});

test('generic relinker rewrites ipfs, gateway, nested and bare references for any NFT metadata', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'vault-'));
  try {
    fakeCollection(tmp);
    const files = ['1.png', '2.mp4', 'thumbs/2.png'];
    const base = 'https://host/sets/abc/';
    const r = await relinkAnyMetadata(join(tmp, 'metadata'), { newBase: base, files });
    assert.equal(r.changed, 4);
    const m2 = JSON.parse(readFileSync(join(tmp, 'metadata', '2.json'), 'utf8'));
    assert.equal(m2.image, `${base}thumbs/2.png`);
    assert.equal(m2.animation_url, `${base}2.mp4`);
    assert.equal(m2.properties.files[0].uri, `${base}2.mp4`);
    // Repeatable: previous base is swapped, nothing else touched.
    const again = relinkObject(m2, { newBase: 'https://other/sets/def/', files: new Set(files), prevBase: base });
    assert.equal(again, 3);
    assert.equal(m2.image, 'https://other/sets/def/thumbs/2.png');
    const d = { image: 'data:image/svg+xml;base64,AAAA' };
    assert.equal(relinkObject(d, { newBase: base, files: new Set(files) }), 0);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});

test('pin(provider=vault) returns a set url and export writes a static site', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'vault-'));
  try {
    fakeCollection(tmp);
    const r = await pin(join(tmp, 'images'), { provider: 'vault', vaultDir: join(tmp, 'v'), publicUrl: 'https://u.github.io/r', name: 'x' });
    assert.equal(r.provider, 'vault');
    assert.equal(r.uri, `https://u.github.io/r/sets/${r.cid}/`);
    assert.equal(r.instructions.length, 0);
    const vault = await new Vault(join(tmp, 'v')).load();
    const ex = await vault.exportSite();
    assert.ok(existsSync(join(ex.dir, 'index.html')));
    assert.ok(existsSync(join(ex.dir, '.nojekyll')));
    assert.ok(existsSync(join(ex.dir, 'sets', r.cid, 'thumbs', '2.png')));
    assert.ok(existsSync(join(ex.dir, 'sets', r.cid, 'index.html')));
    const site = JSON.parse(readFileSync(join(ex.dir, 'vault.json'), 'utf8'));
    assert.ok(site.sets[r.cid]);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
});
