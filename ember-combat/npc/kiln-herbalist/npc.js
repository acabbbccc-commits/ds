import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'kiln-herbalist',
  name: '焼土の薬師',
  alias: 'ラナ・クリフ',
  reference: 'apron',
  tailoring: { front: 'potionRack', back: 'utility', hem: -0.14, hat: 0.94, cape: 0 },
  height: 1.75,
  shape: { width: 0.98, build: 1.03 },
  palette: { cloth: 0xa15a37, metal: 0x59483c, trim: 0xd3af71, skin: 0xa67c68 },
  loadout: { armor: 'apron', head: 'cap', weapon: 'crook', offhand: 'lantern' },
  combat: {
    hp: 255, ar: 61, speed: 2.74, pause: 0.92, souls: 555,
    attacks: [
      strike('hook', { reach: 2.15 }),
      specialActions.kick,
      specialActions.cast,
    ],
  },
});
