import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'veil-measurer',
  name: '風見台の測星師',
  alias: 'タレス・クイン',
  reference: 'hat',
  tailoring: { front: 'flatCrown', back: 'chartCase', hem: -0.24, hat: 1.14, cape: 0 },
  height: 1.93,
  shape: { width: 0.9, build: 0.96 },
  palette: { cloth: 0x58527c, metal: 0x555266, trim: 0xcaa2a9, skin: 0xac785f },
  loadout: { armor: 'robe', head: 'widehat', weapon: 'staff', offhand: 'book' },
  combat: {
    hp: 320, ar: 76, speed: 2.57, pause: 0.94, souls: 720,
    attacks: [
      specialActions.cast,
      specialActions.cleave,
      strike('hook', { reach: 2.2 }),
    ],
  },
});
