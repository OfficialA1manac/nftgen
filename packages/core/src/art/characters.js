// NaaNime-FlareResolve cast: one approved design per fighter.
// Built from the user's own references (the black-coat character image and the
// stick-fight animation style). Every character, outfit and palette is original.

import { hsl } from '../util/color.js';

const C = (h, s, l) => hsl(h, s, l);

// Shared pose kits (actor space, facing +x).
const STAND = { root: [0, 2], lean: 1, head: 2, fF: [30, 0], fB: [-34, 0], hF: [14, 200], hB: [-10, 196], handF: 'open', handB: 'open', elbowF: [-0.2, 1] };
const GUARD = { root: [0, 26], lean: 10, head: -4, fF: [70, 0], fB: [-78, 0], hF: [118, -36], hB: [70, -6], handF: 'open', handB: 'open' };
const SWORD_GUARD = { root: [0, 26], lean: 8, head: -4, fF: [72, 0], fB: [-76, 0], hF: [80, 40], hB: [120, 30], handF: 'fist', handB: 'fist', katana: -40 };
const PALM = { root: [30, 30], lean: 20, head: -6, fF: [130, 0], fB: [-80, 0], hF: [220, -40], hB: [180, 10], handF: 'open', handB: 'open', face: { shout: 0.7 } };
const SKY = { root: [0, 0], lean: -4, head: -10, fF: [36, 0], fB: [-36, 0], hF: [124, -156], hB: [-20, 200], handF: 'peace', handB: 'open' };
const ROAR = { root: [0, -4], lean: -10, head: -20, fF: [82, 0], fB: [-82, 0], hF: [150, 90], hB: [-150, 90], handF: 'open', handB: 'open', face: { shout: 1 } };
const BLADE_UP = { root: [0, 0], lean: -4, head: -12, fF: [40, 0], fB: [-40, 0], hF: [40, -210], hB: [-60, 150], handF: 'fist', handB: 'open', katana: -90 };
const LUNGE = { root: [60, 40], lean: 28, head: -4, fF: [190, 0], fB: [-40, 0], hF: [200, 50], hB: [250, 60], handF: 'fist', handB: 'fist', katana: 10 };

export const CHARACTERS = {
  'kurogane-rai': {
    name: 'Kurogane Rai', role: 'The Hunter', scene: "Monster's Hunt",
    power: { name: 'Flowing Fang', desc: 'Copies every style he has fought; strikes trail like running water.' },
    style: { color: C(28, 32, 80), hair: C(0, 0, 7), hairStyle: 'messy', eyes: 'angry', eyeColor: C(2, 85, 48), glowEyes: 0.35, auraHue: 2,
      coat: C(0, 0, 9), coatLong: true, lapels: true, shirt: C(30, 8, 90), collar: true, belt: C(0, 0, 14), buckle: C(0, 0, 55), pants: C(0, 0, 11), cuffs: true, boots: C(0, 0, 6) },
    front: { scar: true },
    palette: [['Skin', C(28, 32, 80)], ['Coat', C(0, 0, 9)], ['Shirt', C(30, 8, 90)], ['Eyes', C(2, 85, 48)], ['Hair', C(0, 0, 7)], ['Aura', C(2, 90, 60)]],
    poses: { stand: STAND, guard: GUARD, power: PALM },
  },

  'sorai': {
    name: 'Sorai the Unbound', role: 'The Untouchable', scene: 'Boundless Realm',
    power: { name: 'Boundless Realm', desc: 'Two raised fingers fold the world into a starfield where only he can move.' },
    style: { color: C(34, 30, 84), hair: C(268, 40, 42), hairStyle: 'messy', eyes: 'glow', eyeColor: C(44, 100, 62), glowEyes: 0.8, auraHue: 44,
      coat: C(40, 22, 86), coatLong: true, lapels: true, shirt: C(250, 20, 12), collar: true, pants: C(250, 18, 14), boots: C(250, 15, 9), belt: C(44, 60, 40) },
    palette: [['Skin', C(34, 30, 84)], ['Coat', C(40, 22, 86)], ['Inner', C(250, 20, 12)], ['Hair', C(268, 40, 42)], ['Eyes', C(44, 100, 62)], ['Aura', C(44, 90, 60)]],
    poses: { stand: STAND, guard: { ...STAND, hF: [44, -128], handF: 'open', head: 8 }, power: SKY },
  },

  'garanmaru': {
    name: 'Oni-Ou Garanmaru', role: 'The Calamity', scene: 'Laughter of Calamity', scale: 1.08,
    power: { name: 'Severing Storm', desc: 'His laughter opens a dark realm where unseen blades cut everything at once.' },
    style: { color: C(20, 30, 30), hair: C(150, 30, 70), hairStyle: 'messy', eyes: 'angry', eyeColor: C(140, 90, 58), glowEyes: 1, auraHue: 140,
      mouthColor: C(0, 0, 4), pants: C(30, 20, 82), belt: C(140, 50, 30), boots: C(20, 20, 14), bandages: C(30, 20, 82) },
    palette: [['Skin', C(20, 30, 30)], ['Hair', C(150, 30, 70)], ['Trousers', C(30, 20, 82)], ['Sash', C(140, 50, 30)], ['Eyes', C(140, 90, 58)], ['Aura', C(140, 90, 60)]],
    poses: { stand: { ...STAND, hF: [130, 120], hB: [-130, 120] }, guard: { ...STAND, hF: [78, -30], hB: [86, -26], head: 6 }, power: { ...ROAR, face: { laugh: 1 }, lean: -20, head: -32, hF: [170, -20], hB: [-170, -20] } },
  },

  'kuroha': {
    name: 'Kuroha Shiden', role: 'The Illusionist', scene: 'Crimson Moon Illusion',
    power: { name: 'Crimson Moon', desc: 'One look into his ignited eye pulls you under a red moon of his making.' },
    style: { color: C(30, 22, 72), hair: C(220, 30, 16), hairStyle: 'swept', eyes: 'glow', eyeColor: C(358, 100, 55), glowEyes: 0.5, auraHue: 358,
      coat: C(215, 30, 20), coatLong: true, lapels: true, shirt: C(0, 0, 70), scarf: C(0, 0, 76), pants: C(215, 25, 14), boots: C(215, 20, 9) },
    palette: [['Skin', C(30, 22, 72)], ['Coat', C(215, 30, 20)], ['Scarf', C(0, 0, 76)], ['Hair', C(220, 30, 16)], ['Eyes', C(358, 100, 55)], ['Aura', C(358, 90, 55)]],
    poses: { stand: STAND, guard: { ...STAND, hF: [40, -130], head: 16, face: { open: 0.1 } }, power: { ...STAND, hF: [150, 60], hB: [-60, 190], head: -8 } },
  },

  'gin': {
    name: 'Gin Kazemaru', role: 'The Rival', scene: 'Crimson Moon Illusion',
    power: { name: 'Cold Sight', desc: 'An ice-blue eye that reads intent - the one gaze that can meet the crimson moon.' },
    style: { color: C(26, 35, 62), hair: C(30, 50, 24), hairStyle: 'messy', eyes: 'glow', eyeColor: C(195, 100, 66), glowEyes: 0.5, auraHue: 195,
      hood: C(170, 25, 26), coat: C(170, 22, 30), coatLong: false, shirt: C(40, 20, 70), pants: C(170, 15, 18), boots: C(30, 30, 20), belt: C(30, 40, 30) },
    palette: [['Skin', C(26, 35, 62)], ['Hood', C(170, 25, 26)], ['Shirt', C(40, 20, 70)], ['Hair', C(30, 50, 24)], ['Eyes', C(195, 100, 66)], ['Aura', C(195, 90, 60)]],
    poses: { stand: STAND, guard: GUARD, power: { ...STAND, hF: [70, -150], head: -6 } },
  },

  'hinoe': {
    name: 'Hinoe Kagutsu', role: 'The Last Flame', scene: 'Lifeforce Ascension',
    power: { name: 'Lifeforce Ascension', desc: 'Burns a lifetime of strength in one minute - a pillar of white-gold fire.' },
    style: { color: C(24, 40, 52), hair: C(48, 70, 86), hairStyle: 'messy', eyes: 'angry', eyeColor: C(48, 100, 70), glowEyes: 0.4, auraHue: 44,
      coat: C(350, 60, 32), lapels: false, shirt: C(0, 0, 92), belt: C(44, 80, 50), pants: C(350, 20, 16), cuffs: true, boots: C(0, 0, 10), bandages: C(0, 0, 92) },
    palette: [['Skin', C(24, 40, 52)], ['Jacket', C(350, 60, 32)], ['Wraps', C(0, 0, 92)], ['Hair', C(48, 70, 86)], ['Belt', C(44, 80, 50)], ['Aura', C(44, 90, 60)]],
    poses: { stand: STAND, guard: { ...GUARD, root: [0, 60], lean: 20, hF: [30, 130], hB: [10, 130] }, power: ROAR },
  },

  'shion': {
    name: 'Shion Raiga', role: 'The Overload', scene: 'Full Surge',
    power: { name: 'Full Surge', desc: 'Every limb at one hundred percent; dark whips of power lash from his back.' },
    style: { color: C(30, 30, 66), hair: C(200, 30, 20), hairStyle: 'messy', eyes: 'angry', eyeColor: C(185, 100, 72), glowEyes: 0.9, auraHue: 185,
      hood: C(225, 40, 22), coat: C(225, 40, 24), shirt: C(0, 0, 85), gloves: C(0, 0, 82), pants: C(225, 30, 14), boots: C(0, 0, 88), belt: C(0, 0, 12) },
    palette: [['Skin', C(30, 30, 66)], ['Hoodie', C(225, 40, 24)], ['Gloves', C(0, 0, 82)], ['Hair', C(200, 30, 20)], ['Eyes', C(185, 100, 72)], ['Aura', C(185, 90, 60)]],
    poses: { stand: STAND, guard: { ...GUARD, root: [-10, 80], lean: 26, hF: [50, 60], hB: [20, 80] }, power: { root: [40, 60], lean: 30, fF: [180, 0], fB: [0, 0], hF: [80, 110], hB: [-70, 60], handF: 'fist', handB: 'fist', head: -6, face: { shout: 1 } } },
  },

  'homura': {
    name: 'Homura Tenka', role: 'The Detonator', scene: 'Detonation', scale: 0.96,
    power: { name: 'Detonation', desc: 'Volatile sweat gathers into his palms - every grin ends in a blast.' },
    style: { color: C(26, 45, 58), hair: C(8, 75, 42), hairStyle: 'messy', eyes: 'angry', eyeColor: C(30, 100, 55), auraHue: 30,
      shirt: C(0, 0, 92), pants: C(90, 15, 28), cuffs: true, gloves: C(100, 25, 24), boots: C(30, 30, 14), belt: C(30, 30, 30), bandages: C(0, 0, 92) },
    palette: [['Skin', C(26, 45, 58)], ['Hair', C(8, 75, 42)], ['Tank', C(0, 0, 92)], ['Cargo', C(90, 15, 28)], ['Gloves', C(100, 25, 24)], ['Blast', C(30, 90, 60)]],
    poses: { stand: STAND, guard: { ...GUARD, hF: [-40, 30], hB: [-70, 40], face: { laugh: 1 } }, power: { ...PALM, face: { laugh: 1 }, hF: [215, -30], hB: [200, 20] } },
  },

  'yami': {
    name: 'Yami Kurou', role: 'The Shadow Blade', scene: 'Abyss Core',
    power: { name: 'Abyss Core', desc: 'Darkness folds into the tip of his blade, then detonates outward.' },
    style: { color: C(30, 18, 76), hair: C(210, 10, 82), hairStyle: 'swept', eyes: 'glow', eyeColor: C(275, 100, 72), glowEyes: 0.7, auraHue: 272,
      coat: C(160, 18, 16), coatLong: true, lapels: true, shirt: C(0, 0, 14), collar: true, pants: C(160, 15, 12), boots: C(0, 0, 8), belt: C(0, 0, 40),
      weapon: 'katana', bladeColor: C(272, 30, 70), bladeGlow: C(275, 100, 78), hiltColor: C(160, 20, 20) },
    palette: [['Skin', C(30, 18, 76)], ['Coat', C(160, 18, 16)], ['Hair', C(210, 10, 82)], ['Blade', C(272, 30, 70)], ['Eyes', C(275, 100, 72)], ['Aura', C(272, 90, 60)]],
    poses: { stand: { ...STAND, hF: [60, 180], handF: 'fist', katana: 70 }, guard: SWORD_GUARD, power: BLADE_UP },
  },

  'tsukasa': {
    name: 'Tsukasa Mikage', role: 'The Clear Eye', scene: 'Clear Sight',
    power: { name: 'Clear Sight', desc: 'He sees through skin to the muscle deciding to move - then one cut.' },
    style: { color: C(24, 40, 60), hair: C(14, 60, 22), hairStyle: 'swept', eyes: 'glow', eyeColor: C(180, 100, 80), auraHue: 176, headband: C(0, 0, 94),
      coat: C(22, 60, 40), shirt: C(30, 20, 84), pants: C(30, 20, 18), boots: C(30, 20, 10), belt: C(0, 0, 94),
      weapon: 'katana', twoHand: true, bladeColor: C(30, 10, 22), bladeGlow: C(180, 100, 75) },
    palette: [['Skin', C(24, 40, 60)], ['Jacket', C(22, 60, 40)], ['Headband', C(0, 0, 94)], ['Hair', C(14, 60, 22)], ['Eyes', C(180, 100, 80)], ['Aura', C(176, 90, 60)]],
    poses: { stand: { ...STAND, hF: [60, 180], handF: 'fist', katana: 80 }, guard: SWORD_GUARD, power: LUNGE },
  },

  'raido': {
    name: 'Raido Tsurugane', role: 'The One-Armed', scene: 'One-Armed Stand',
    power: { name: 'Blast Cleaver', desc: 'One arm, one cleaver - every swing detonates along the edge.' },
    style: { color: C(22, 40, 34), hair: C(0, 0, 90), hairStyle: 'swept', eyes: 'angry', eyeColor: C(45, 100, 70), auraHue: 40, oneArm: 'F',
      weapon: 'cleaver', accent: C(0, 0, 70), bladeColor: C(30, 10, 72), bladeGlow: C(40, 100, 70), headband: C(0, 0, 72), belt: C(0, 70, 36),
      pants: C(0, 0, 12), boots: C(0, 0, 8), bandages: C(0, 0, 92), coat: C(0, 0, 14) },
    palette: [['Skin', C(22, 40, 34)], ['Coat', C(0, 0, 14)], ['Sash', C(0, 70, 36)], ['Hair', C(0, 0, 90)], ['Eyes', C(45, 100, 70)], ['Blast', C(40, 90, 60)]],
    poses: { stand: { ...STAND, hB: [130, -40], katana: -60, handB: 'fist' }, guard: { ...GUARD, hB: [60, -170], katana: -110, handB: 'fist' }, power: { ...LUNGE, hB: [230, 60], katana: 25, face: { shout: 1 } } },
  },

  'mizuchi': {
    name: 'Mizuchi Ren', role: 'The River', scene: 'Tide & Gale',
    power: { name: 'Tide Form', desc: 'Rings of water turn around him; his cut flows like a current.' },
    style: { color: C(28, 30, 76), hair: C(220, 40, 16), hairStyle: 'swept', eyes: 'glow', eyeColor: C(195, 100, 80), auraHue: 200,
      coat: C(185, 45, 30), coatLong: true, lapels: true, shirt: C(0, 0, 90), pants: C(220, 25, 14), boots: C(220, 20, 9), belt: C(0, 0, 90),
      weapon: 'katana', twoHand: true, bladeColor: C(28, 40, 46), bladeGlow: C(195, 100, 72), hiltColor: C(28, 40, 30) },
    palette: [['Skin', C(28, 30, 76)], ['Coat', C(185, 45, 30)], ['Shirt', C(0, 0, 90)], ['Hair', C(220, 40, 16)], ['Eyes', C(195, 100, 80)], ['Aura', C(200, 90, 60)]],
    poses: { stand: { ...STAND, hF: [60, 180], handF: 'fist', katana: 80 }, guard: SWORD_GUARD, power: { ...BLADE_UP, hF: [40, -170], hB: [90, -160], katana: -80, handB: 'fist' } },
  },

  'kazane': {
    name: 'Kazane Hayate', role: 'The Gale', scene: 'Tide & Gale',
    power: { name: 'Gale Form', desc: 'A vortex of wind wraps him; his leap-cut lands like a storm front.' },
    style: { color: C(24, 38, 64), hair: C(6, 65, 38), hairStyle: 'messy', eyes: 'angry', eyeColor: C(130, 80, 70), auraHue: 130,
      coat: C(38, 30, 70), coatLong: true, lapels: true, shirt: C(0, 0, 14), pants: C(0, 0, 30), boots: C(30, 20, 12), belt: C(0, 0, 14), bandages: C(0, 0, 90),
      weapon: 'katana', twoHand: true, bladeColor: C(28, 40, 46), bladeGlow: C(130, 80, 80), hiltColor: C(28, 40, 30) },
    palette: [['Skin', C(24, 38, 64)], ['Coat', C(38, 30, 70)], ['Inner', C(0, 0, 14)], ['Hair', C(6, 65, 38)], ['Eyes', C(130, 80, 70)], ['Aura', C(130, 80, 60)]],
    poses: { stand: { ...STAND, hF: [60, 180], handF: 'fist', katana: 80 }, guard: SWORD_GUARD, power: LUNGE },
  },
};
