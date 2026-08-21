import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ROSTER, resolveCharacter, resolveCast, rollCollection, checkLicensed, licensedInCast, HOMAGE,
} from '../src/index.js';

test('homage characters are curated roster entries, not derived', () => {
  for (const name of ['Itaru Kurogane', 'Madoka Rensei']) {
    const c = resolveCharacter(name);
    assert.equal(c.source, 'roster', name);
    assert.ok(ROSTER.some((r) => r.id === c.id));
  }
  assert.equal(resolveCharacter('itaru kurogane').id, 'itaru-kurogane');
});

test('derived characters are deterministic across calls', () => {
  const a = resolveCharacter('Kuro Hoshizaki');
  const b = resolveCharacter('Kuro Hoshizaki');
  assert.equal(a.source, 'derived');
  assert.deepEqual(a, b);
});

test('resolveCast dedupes and falls back to the roster', () => {
  assert.equal(resolveCast('Itaru Kurogane, itaru-kurogane').length, 1);
  assert.equal(resolveCast('').length, ROSTER.length);
});

test('licensed guard catches franchise names and offers homage', () => {
  assert.deepEqual(checkLicensed('Itachi'), { licensed: true, slug: 'itachi', suggestion: 'Itaru Kurogane' });
  assert.equal(checkLicensed('Uchiha Madara').suggestion, 'Madoka Rensei');
  assert.equal(checkLicensed('Goku').licensed, true);
  assert.equal(checkLicensed('Uzumaki Boruto').licensed, true);
  assert.equal(checkLicensed('Itaru Kurogane').licensed, false);
  assert.equal(checkLicensed('Nova Akari').licensed, false);
  assert.equal(licensedInCast(['Itaru Kurogane', 'Madara', 'Luffy']).length, 2);
  // Every curated homage must itself be clear.
  for (const s of new Set(Object.values(HOMAGE))) assert.equal(checkLicensed(s).licensed, false, s);
});

test('rollCollection is seed-deterministic and honours exclude', () => {
  const cast = resolveCast('Itaru Kurogane,Madoka Rensei');
  const a = rollCollection({ cast, count: 4, seedBase: 's', animated: true });
  const b = rollCollection({ cast, count: 4, seedBase: 's', animated: true });
  assert.deepEqual(a.map((t) => t.dna), b.map((t) => t.dna));
  assert.equal(new Set(a.map((t) => t.dna)).size, 4);

  const exclude = new Set(a.map((t) => t.dna));
  const c = rollCollection({ cast, count: 4, seedBase: 's', animated: true, exclude });
  for (const t of c) assert.ok(!exclude.has(t.dna), 'excluded DNA was re-rolled');
  // String hashes are accepted too.
  const d = rollCollection({ cast, count: 2, seedBase: 's', animated: true, exclude: new Set(a.map((t) => String(t.dnaHash))) });
  for (const t of d) assert.ok(!a.some((x) => x.dnaHash === t.dnaHash));
});

test('count == cast length gives one token per character', () => {
  const cast = resolveCast('Itaru Kurogane,Madoka Rensei');
  const tokens = rollCollection({ cast, count: 2, seedBase: 'g', animated: true });
  assert.deepEqual(tokens.map((t) => t.character.id), ['itaru-kurogane', 'madoka-rensei']);
});
