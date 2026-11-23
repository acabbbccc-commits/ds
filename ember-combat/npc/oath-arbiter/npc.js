import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'oath-arbiter',
  name: '境界条約の審問官',
  alias: 'サイラス・ヴェイル',
  reference: 'hat',
  tailoring: { front: 'hatFold', back: 'waxCase', hem: -0.12, hat: 1.18, cape: 0 },
  height: 1.93,
  shape: { width: 0.88, build: 0.95 },
  palette: { cloth: 0x40577d, metal: 0x55545a, trim: 0xbb8b52, skin: 0x8d624e },
  loadout: { armor: 'surcoat', head: 'widehat', weapon: 'rapier', offhand: 'book' },
  combat: {
    hp: 245, ar: 59, speed: 2.85, pause: 0.8, souls: 550,
    attacks: [
      strike('thrust', { tempo: .8, reach: 2.37 }),
      strike('backcut'),
      specialActions.cast,
    ],
  },
});
