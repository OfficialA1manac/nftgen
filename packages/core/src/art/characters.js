// NaaNime-FlareResolve cast: one approved design per fighter.
// Designs come from the user's own references (the black-coat character
// image and the stick-fight animation style); all characters are original.

import { hsl } from '../util/color.js';

const C = (h, s, l) => hsl(h, s, l);

export const CHARACTERS = {
  'kurogane-rai': {
    name: 'Kurogane Rai',
    role: 'The Hunter',
    scene: "Monster's Hunt",
    power: { name: 'Flowing Fang', desc: 'Copies every style he has fought; strikes trail like running water.' },
    style: {
      color: C(28, 32, 80), hair: C(0, 0, 7), hairStyle: 'messy',
      eyes: 'angry', eyeColor: C(2, 85, 48), glowEyes: 0.35, auraHue: 2,
      coat: C(0, 0, 9), coatLong: true, lapels: true,
      shirt: C(30, 8, 90), collar: true,
      belt: C(0, 0, 14), buckle: C(0, 0, 55),
      pants: C(0, 0, 11), cuffs: true, boots: C(0, 0, 6),
    },
    palette: [['Skin', C(28, 32, 80)], ['Coat', C(0, 0, 9)], ['Shirt', C(30, 8, 90)], ['Eyes', C(2, 85, 48)], ['Hair', C(0, 0, 7)], ['Belt', C(0, 0, 55)], ['Aura', C(2, 90, 60)]],
    poses: {
      stand: { root: [0, 2], lean: 1, head: 2, fF: [30, 0], fB: [-34, 0], hF: [14, 200], hB: [-10, 196], handF: 'open', handB: 'fist', elbowF: [-0.2, 1] },
      guard: { root: [0, 26], lean: 10, head: -4, fF: [70, 0], fB: [-78, 0], hF: [118, -36], hB: [70, -6], handF: 'open', handB: 'open' },
      power: { root: [30, 30], lean: 20, head: -6, fF: [130, 0], fB: [-80, 0], hF: [220, -40], hB: [180, 10], handF: 'open', handB: 'open', face: { shout: 0.7 } },
    },
  },
};
