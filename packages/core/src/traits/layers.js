// Trait layers.
//
// A token = a character sheet (who) + a roll across these layers (how they show
// up this time). Weights are relative, not percentages; `weight: 1` is the
// baseline and rarer options carry smaller weights.
//
// `tier` is the option's own rarity band and feeds the token-level rarity score.

export const TIERS = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];
export const TIER_RANK = Object.fromEntries(TIERS.map((t, i) => [t, i]));

const o = (id, name, weight, tier = 'common', extra = {}) => ({ id, name, weight, tier, ...extra });

export const LAYERS = [
  {
    id: 'background', name: 'Background', options: [
      o('neon-alley', 'Neon Alley', 100, 'common', { mood: 'urban' }),
      o('sakura-court', 'Sakura Court', 95, 'common', { mood: 'serene' }),
      o('moonlit-shrine', 'Moonlit Shrine', 80, 'common', { mood: 'serene' }),
      o('skyfall-bridge', 'Skyfall Bridge', 70, 'uncommon', { mood: 'epic' }),
      o('ember-dusk', 'Ember Dusk', 60, 'uncommon', { mood: 'warm' }),
      o('frozen-terrace', 'Frozen Terrace', 55, 'uncommon', { mood: 'cold' }),
      o('deep-static', 'Deep Static', 40, 'rare', { mood: 'digital' }),
      o('void-rift', 'Void Rift', 24, 'epic', { mood: 'ominous' }),
      o('gilded-hall', 'Gilded Hall', 12, 'legendary', { mood: 'regal' }),
      o('origin-null', 'Origin Null', 4, 'mythic', { mood: 'absolute' }),
    ],
  },
  {
    id: 'lighting', name: 'Lighting', options: [
      o('noon', 'Noon Clear', 100),
      o('dawn', 'Dawn Glow', 85),
      o('dusk', 'Dusk Burn', 80, 'uncommon'),
      o('night', 'Night Bloom', 70, 'uncommon'),
      o('backlit', 'Backlit Silhouette', 34, 'rare'),
      o('eclipse', 'Eclipse', 10, 'legendary'),
    ],
  },
  {
    id: 'hairStyle', name: 'Hair Style', signature: true, options: [
      o('twin-tails', 'Twin Tails', 100),
      o('hime', 'Hime Cut', 90),
      o('long-straight', 'Long Straight', 90),
      o('ponytail', 'High Ponytail', 85),
      o('wavy', 'Wave Fall', 80),
      o('bob', 'Sharp Bob', 75),
      o('short-messy', 'Messy Short', 70),
      o('spiked', 'Spiked', 65, 'uncommon'),
      o('undercut', 'Undercut', 50, 'uncommon'),
      o('braided', 'Side Braid', 45, 'uncommon'),
    ],
  },
  {
    id: 'hairFinish', name: 'Hair Finish', options: [
      o('natural', 'Natural', 260),
      o('gradient-tips', 'Gradient Tips', 55, 'uncommon'),
      o('inner-color', 'Inner Colour', 40, 'uncommon'),
      o('ashen', 'Ashen', 26, 'rare'),
      o('solar', 'Solar Bleach', 18, 'epic'),
      o('prismatic', 'Prismatic', 6, 'mythic'),
    ],
  },
  {
    id: 'eyeStyle', name: 'Eye Style', signature: true, options: [
      o('gentle', 'Gentle', 100),
      o('sharp', 'Sharp', 95),
      o('bright', 'Bright', 90),
      o('steady', 'Steady', 85),
      o('sly', 'Sly', 70, 'uncommon'),
      o('cold', 'Cold', 65, 'uncommon'),
      o('blazing', 'Blazing', 45, 'rare'),
      o('void', 'Void', 22, 'epic'),
    ],
  },
  {
    id: 'eyeTrait', name: 'Eye Trait', options: [
      o('none', 'None', 300),
      o('glimmer', 'Glimmer', 60, 'uncommon'),
      o('heterochromia', 'Heterochromia', 22, 'rare'),
      o('runic', 'Runic Iris', 12, 'epic'),
      o('starfield', 'Starfield Iris', 5, 'mythic'),
    ],
  },
  {
    id: 'expression', name: 'Expression', options: [
      o('calm', 'Calm', 100),
      o('smirk', 'Smirk', 90),
      o('determined', 'Determined', 85),
      o('joyful', 'Joyful', 80),
      o('shy', 'Shy', 70),
      o('deadpan', 'Deadpan', 60, 'uncommon'),
      o('fierce', 'Fierce', 50, 'uncommon'),
      o('sleepy', 'Sleepy', 45, 'uncommon'),
      o('tearful', 'Tearful', 20, 'rare'),
    ],
  },
  {
    id: 'outfit', name: 'Outfit', options: [
      o('academy', 'Academy Uniform', 100),
      o('street', 'Street Layers', 90),
      o('kimono', 'Kimono', 80),
      o('battle-coat', 'Battle Coat', 75, 'uncommon'),
      o('shrine-robes', 'Shrine Robes', 60, 'uncommon'),
      o('idol-stage', 'Idol Stage', 45, 'rare'),
      o('mech-suit', 'Mech Suit', 30, 'epic'),
      o('ceremonial', 'Ceremonial Armour', 14, 'legendary'),
      o('regalia', 'Founder Regalia', 4, 'mythic'),
    ],
  },
  {
    id: 'headwear', name: 'Headwear', options: [
      o('none', 'None', 420),
      o('ribbon', 'Ribbon', 80),
      o('hairpin', 'Hairpin', 75),
      o('fox-ears', 'Fox Ears', 45, 'uncommon'),
      o('circlet', 'Circlet', 40, 'uncommon'),
      o('horns', 'Horns', 28, 'rare'),
      o('halo', 'Halo', 16, 'epic'),
      o('oni-mask', 'Oni Mask (worn up)', 10, 'legendary'),
      o('crown', 'Null Crown', 3, 'mythic'),
    ],
  },
  {
    id: 'eyewear', name: 'Eyewear', options: [
      o('none', 'None', 620),
      o('glasses', 'Glasses', 45, 'uncommon'),
      o('visor', 'Data Visor', 26, 'rare'),
      o('eyepatch', 'Eyepatch', 20, 'rare'),
      o('shades', 'Shades', 14, 'epic'),
    ],
  },
  {
    id: 'marking', name: 'Face Marking', options: [
      o('none', 'None', 210),
      o('blush', 'Soft Blush', 70),
      o('tear-mark', 'Tear Mark', 40, 'uncommon'),
      o('whiskers', 'Whisker Marks', 30, 'uncommon'),
      o('scar', 'Cheek Scar', 22, 'rare'),
      o('sigil', 'Rune Sigil', 12, 'epic'),
    ],
  },
  {
    id: 'aura', name: 'Aura', options: [
      o('none', 'Dormant', 165),
      o('faint', 'Faint', 80),
      o('radiant', 'Radiant', 40, 'uncommon'),
      o('surging', 'Surging', 18, 'rare'),
      o('overload', 'Overload', 7, 'legendary'),
    ],
  },
  {
    id: 'weapon', name: 'Weapon', options: [
      o('none', 'None', 300),
      o('katana', 'Katana', 60, 'uncommon'),
      o('bo-staff', 'Bo Staff', 40, 'uncommon'),
      o('spirit-gauntlets', 'Spirit Gauntlets', 16, 'epic'),
    ],
  },
  {
    id: 'companion', name: 'Companion', options: [
      o('none', 'None', 300),
      o('paper-crane', 'Paper Crane', 45, 'uncommon'),
      o('rune-cube', 'Rune Cube', 35, 'uncommon'),
      o('chibi-spirit', 'Chibi Spirit', 24, 'rare'),
      o('nine-wisp', 'Nine-Tail Wisp', 9, 'legendary'),
    ],
  },
  {
    id: 'frame', name: 'Frame', options: [
      o('none', 'None', 340),
      o('thin-line', 'Thin Line', 60),
      o('rune-etch', 'Rune Etch', 30, 'rare'),
      o('gilded', 'Gilded', 14, 'epic'),
      o('holo', 'Holo Edge', 6, 'mythic'),
    ],
  },
];

/**
 * Action layer - what the character is doing. Every token has one: animated
 * tokens play the full loop, stills freeze on the clip's key pose. `frames`
 * and `fps` mirror the clip in art/actions.js.
 */
export const MOTION_LAYER = {
  id: 'motion', name: 'Action', options: [
    o('battle-stance', 'Battle Stance', 100, 'common', { fps: 12, frames: 24 }),
    o('one-two', 'One-Two Combo', 90, 'common', { fps: 15, frames: 30 }),
    o('victory-sign', 'Victory Pose', 80, 'common', { fps: 15, frames: 30 }),
    o('taunt', 'Come At Me', 70, 'common', { fps: 14, frames: 28 }),
    o('crescent-kick', 'Crescent Kick', 60, 'uncommon', { fps: 16, frames: 32 }),
    o('power-up', 'Power Up', 52, 'uncommon', { fps: 18, frames: 36 }),
    o('flash-step', 'Flash Step', 34, 'rare', { fps: 15, frames: 30 }),
    o('iaido-slash', 'Iaido Slash', 30, 'rare', { fps: 16, frames: 32 }),
    o('rising-dragon', 'Rising Dragon', 16, 'epic', { fps: 18, frames: 36 }),
    o('spirit-cannon', 'Spirit Cannon', 14, 'epic', { fps: 20, frames: 40 }),
    o('sky-barrage', 'Sky Barrage', 7, 'legendary', { fps: 20, frames: 40 }),
    o('awakening', 'Awakening', 3, 'mythic', { fps: 20, frames: 48 }),
  ],
};

export const LAYER_BY_ID = Object.fromEntries([...LAYERS, MOTION_LAYER].map((l) => [l.id, l]));

export function optionById(layerId, optionId) {
  return LAYER_BY_ID[layerId]?.options.find((x) => x.id === optionId) ?? null;
}
