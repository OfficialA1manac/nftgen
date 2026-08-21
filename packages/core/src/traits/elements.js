// Elements drive aura colour, particle behaviour and part of the lore text.
import { hsl } from '../util/color.js';

export const ELEMENTS = {
  ember:  { name: 'Ember',  hue: 14,  particle: 'spark',   glow: 0.9, verb: 'burns' },
  frost:  { name: 'Frost',  hue: 196, particle: 'crystal', glow: 0.7, verb: 'stills' },
  storm:  { name: 'Storm',  hue: 258, particle: 'bolt',    glow: 1.0, verb: 'strikes' },
  bloom:  { name: 'Bloom',  hue: 330, particle: 'petal',   glow: 0.6, verb: 'blooms' },
  void:   { name: 'Void',   hue: 276, particle: 'rift',    glow: 0.85, verb: 'unmakes' },
  lumen:  { name: 'Lumen',  hue: 48,  particle: 'mote',    glow: 1.0, verb: 'reveals' },
  tide:   { name: 'Tide',   hue: 178, particle: 'droplet', glow: 0.65, verb: 'carries' },
  quake:  { name: 'Quake',  hue: 30,  particle: 'shard',   glow: 0.5, verb: 'endures' },
  spirit: { name: 'Spirit', hue: 152, particle: 'wisp',    glow: 0.8, verb: 'guides' },
  steel:  { name: 'Steel',  hue: 210, particle: 'shard',   glow: 0.55, verb: 'holds' },
  toxin:  { name: 'Toxin',  hue: 96,  particle: 'bubble',  glow: 0.75, verb: 'seeps' },
  mirage: { name: 'Mirage', hue: 300, particle: 'mote',    glow: 0.7, verb: 'deceives' },
};

export const ELEMENT_IDS = Object.keys(ELEMENTS);

export function elementAura(id) {
  const e = ELEMENTS[id] ?? ELEMENTS.spirit;
  return { core: hsl(e.hue, 92, 66), halo: hsl(e.hue + 18, 88, 52), spark: hsl(e.hue - 12, 96, 74) };
}
