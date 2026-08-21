// The NaAnime cast.
//
// Two ways a character can exist:
//   1. A curated roster entry below - hand-tuned palette and signature traits.
//   2. Any name the user types. `resolveCharacter` derives a stable archetype
//      from the name's hash, so "Kuro Hoshizaki" always produces the same
//      character sheet on every machine, forever.
//
// Curated entries are original NaAnime characters, not licensed likenesses.

import { hash32, Rng } from '../util/rng.js';
import { hsl } from '../util/color.js';
import { ELEMENT_IDS, ELEMENTS } from './elements.js';

const c = (h, s, l) => hsl(h, s, l);

export const ROSTER = [
  {
    id: 'nova-akari', name: 'Nova Akari', title: 'The Kindling Star', element: 'ember',
    skin: c(28, 62, 84), hair: c(6, 82, 58), eyes: c(38, 96, 58), outfit: c(348, 68, 42), accent: c(45, 98, 62),
    hairStyle: 'twin-tails', eyeStyle: 'blazing', build: 'lithe',
    lore: 'First to run at the wall and last to admit she is tired.',
  },
  {
    id: 'yuki-shirogane', name: 'Yuki Shirogane', title: 'Silence of the Ninth Winter', element: 'frost',
    skin: c(26, 40, 90), hair: c(200, 26, 88), eyes: c(198, 88, 62), outfit: c(210, 40, 34), accent: c(190, 90, 78),
    hairStyle: 'hime', eyeStyle: 'cold', build: 'tall',
    lore: 'Speaks rarely. When she does, the room listens or it freezes.',
  },
  {
    id: 'raiden-kuro', name: 'Raiden Kuro', title: 'Thunderbrand', element: 'storm',
    skin: c(30, 46, 74), hair: c(262, 54, 30), eyes: c(272, 92, 66), outfit: c(250, 44, 26), accent: c(268, 96, 70),
    hairStyle: 'spiked', eyeStyle: 'sharp', build: 'broad',
    lore: 'Carries a blade he has never drawn in anger. Yet.',
  },
  {
    id: 'sakura-mei', name: 'Sakura Mei', title: 'Petalfall Envoy', element: 'bloom',
    skin: c(24, 58, 87), hair: c(336, 74, 76), eyes: c(320, 70, 56), outfit: c(340, 52, 62), accent: c(350, 88, 84),
    hairStyle: 'wavy', eyeStyle: 'gentle', build: 'petite',
    lore: 'Every treaty she has signed was sealed with a flower, not a stamp.',
  },
  {
    id: 'kage-ren', name: 'Kage Ren', title: 'The Unwritten', element: 'void',
    skin: c(28, 30, 70), hair: c(280, 40, 22), eyes: c(284, 96, 62), outfit: c(276, 38, 18), accent: c(290, 92, 60),
    hairStyle: 'long-straight', eyeStyle: 'void', build: 'lithe',
    lore: 'His name is missing from every registry. He prefers it that way.',
  },
  {
    id: 'hikari-sora', name: 'Hikari Sora', title: 'Dawnbringer', element: 'lumen',
    skin: c(30, 56, 86), hair: c(46, 88, 72), eyes: c(50, 92, 60), outfit: c(42, 62, 58), accent: c(56, 96, 76),
    hairStyle: 'bob', eyeStyle: 'bright', build: 'average',
    lore: 'Smiles first, thinks second, is somehow always right.',
  },
  {
    id: 'mizuki-nami', name: 'Mizuki Nami', title: 'Keeper of the Slow Tide', element: 'tide',
    skin: c(26, 50, 78), hair: c(180, 62, 52), eyes: c(174, 86, 48), outfit: c(190, 54, 40), accent: c(168, 90, 66),
    hairStyle: 'ponytail', eyeStyle: 'gentle', build: 'average',
    lore: 'Patient to a fault. The sea taught her that everything returns.',
  },
  {
    id: 'iwa-genji', name: 'Iwa Genji', title: 'Mountain That Waits', element: 'quake',
    skin: c(26, 52, 62), hair: c(24, 44, 26), eyes: c(32, 76, 44), outfit: c(30, 40, 32), accent: c(38, 84, 58),
    hairStyle: 'undercut', eyeStyle: 'steady', build: 'broad',
    lore: 'Has never lost a staring contest, an argument, or a friend.',
  },
  {
    id: 'tama-kitsune', name: 'Tama Kitsune', title: 'Nine Answers, One Question', element: 'spirit',
    skin: c(28, 60, 85), hair: c(34, 84, 66), eyes: c(148, 82, 50), outfit: c(150, 44, 40), accent: c(160, 92, 64),
    hairStyle: 'twin-tails', eyeStyle: 'sly', build: 'petite',
    lore: 'Answers every question with a better one.',
  },
  {
    id: 'hagane-rei', name: 'Hagane Rei', title: 'Edge of the Given Word', element: 'steel',
    skin: c(28, 34, 80), hair: c(212, 24, 46), eyes: c(206, 70, 52), outfit: c(214, 30, 30), accent: c(200, 66, 70),
    hairStyle: 'short-messy', eyeStyle: 'sharp', build: 'tall',
    lore: 'Keeps promises the way other people keep receipts.',
  },
  {
    id: 'doku-aoi', name: 'Doku Aoi', title: 'The Pleasant Poison', element: 'toxin',
    skin: c(28, 44, 82), hair: c(100, 62, 46), eyes: c(88, 88, 54), outfit: c(108, 46, 30), accent: c(94, 94, 62),
    hairStyle: 'wavy', eyeStyle: 'sly', build: 'lithe',
    lore: 'Excellent company. Terrible idea to accept her tea.',
  },
  {
    id: 'shinkiro-ayame', name: 'Shinkiro Ayame', title: 'Portrait of Someone Else', element: 'mirage',
    skin: c(30, 48, 83), hair: c(298, 66, 62), eyes: c(304, 90, 64), outfit: c(292, 50, 44), accent: c(312, 92, 72),
    hairStyle: 'hime', eyeStyle: 'void', build: 'average',
    lore: 'No two people describe her the same way. All of them are correct.',
  },
  {
    id: 'itaru-kurogane', name: 'Itaru Kurogane', title: 'The Crow Who Kept the Oath', element: 'void',
    skin: c(28, 34, 78), hair: c(268, 18, 14), eyes: c(356, 88, 52), outfit: c(270, 32, 12), accent: c(352, 92, 56),
    hairStyle: 'long-straight', eyeStyle: 'void', build: 'lithe',
    lore: 'Carried a secret for his whole village so it would never have to. Crows still follow him.',
  },
  {
    id: 'madoka-rensei', name: 'Madoka Rensei', title: 'Warlord of the Ember Court', element: 'ember',
    skin: c(28, 40, 74), hair: c(262, 22, 12), eyes: c(4, 90, 50), outfit: c(8, 58, 30), accent: c(20, 96, 60),
    hairStyle: 'long-straight', eyeStyle: 'blazing', build: 'tall',
    lore: 'Wanted a world without war badly enough to start one. Fights with a war-fan and a grudge.',
  },
];

const HAIR_STYLES = ['twin-tails', 'hime', 'spiked', 'wavy', 'long-straight', 'bob', 'ponytail', 'undercut', 'short-messy', 'braided'];
const EYE_STYLES = ['blazing', 'cold', 'sharp', 'gentle', 'void', 'bright', 'sly', 'steady'];
const BUILDS = ['petite', 'lithe', 'average', 'tall', 'broad'];

const TITLE_A = ['Wandering', 'Crownless', 'Last', 'Hidden', 'Radiant', 'Quiet', 'Ninefold', 'Broken', 'Rising', 'Sworn'];
const TITLE_B = ['Blade', 'Flame', 'Oath', 'Echo', 'Lantern', 'Tide', 'Star', 'Veil', 'Song', 'Hour'];
const LORE_A = ['Never explains', 'Rarely sleeps', 'Always arrives late', 'Speaks in questions', 'Counts every step', 'Refuses to run', 'Remembers everything', 'Forgets on purpose'];
const LORE_B = ['and always wins', 'and never apologises', 'and it works anyway', 'for reasons no one asks about', 'out of habit, not fear', 'because someone has to'];

/** Slugify a free-text character name into a stable id. */
export function slugify(name) {
  return String(name).trim().toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'unnamed';
}

const bySlug = new Map(ROSTER.map((r) => [r.id, r]));
const byName = new Map(ROSTER.map((r) => [slugify(r.name), r]));

/**
 * Turn any string into a full character sheet.
 * Curated roster names hit the hand-tuned entry; everything else is derived
 * deterministically from the name so it is stable across runs and machines.
 */
export function resolveCharacter(input) {
  const raw = String(input ?? '').trim();
  const slug = slugify(raw);
  const found = bySlug.get(slug) ?? byName.get(slug);
  if (found) return { ...found, source: 'roster', input: raw };

  const rng = new Rng(hash32('naanime:character:' + slug));
  const element = ELEMENT_IDS[hash32(slug) % ELEMENT_IDS.length];
  const eh = ELEMENTS[element].hue;
  // Hair hue orbits the element hue so derived characters still read as a set.
  const hairHue = (eh + rng.int(-40, 40) + 360) % 360;
  const eyeHue = (eh + rng.int(-20, 20) + 360) % 360;

  return {
    id: slug,
    name: raw || 'Unnamed',
    title: `The ${rng.pick(TITLE_A)} ${rng.pick(TITLE_B)}`,
    element,
    skin: c(rng.int(20, 34), rng.int(30, 64), rng.int(60, 90)),
    hair: c(hairHue, rng.int(35, 85), rng.int(24, 78)),
    eyes: c(eyeHue, rng.int(70, 96), rng.int(46, 66)),
    outfit: c((eh + rng.int(120, 240)) % 360, rng.int(34, 68), rng.int(24, 52)),
    accent: c((eh + rng.int(-24, 24) + 360) % 360, rng.int(84, 98), rng.int(58, 78)),
    hairStyle: rng.pick(HAIR_STYLES),
    eyeStyle: rng.pick(EYE_STYLES),
    build: rng.pick(BUILDS),
    lore: `${rng.pick(LORE_A)} ${rng.pick(LORE_B)}.`,
    source: 'derived',
    input: raw,
  };
}

/** Resolve a user-supplied list; falls back to the full roster when empty. */
export function resolveCast(names) {
  const list = (Array.isArray(names) ? names : String(names ?? '').split(/[,\n]/))
    .map((n) => String(n).trim())
    .filter(Boolean);
  if (!list.length) return ROSTER.map((r) => ({ ...r, source: 'roster', input: r.name }));
  const seen = new Set();
  const out = [];
  for (const n of list) {
    const ch = resolveCharacter(n);
    if (seen.has(ch.id)) continue;
    seen.add(ch.id);
    out.push(ch);
  }
  return out;
}
