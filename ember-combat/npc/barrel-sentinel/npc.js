import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'barrel-sentinel',
  name: '樽壁砦の重衛兵',
  alias: 'ブラム・キャスク',
  reference: 'plate',
  tailoring: { front: 'fauld', back: 'metalRidge', hem: 0, hat: 1, cape: 0 },
  height: 1.87,
  shape: { width: 1.32, build: 1.29 },
  palette: { cloth: 0x795f6c, metal: 0x5c6265, trim: 0xcba579, skin: 0xac785f },
  loadout: { armor: 'segmented', head: 'barred', weapon: 'maul', offhand: 'tower' },
  combat: {
    hp: 465, ar: 79, speed: 2.16, pause: 1.14, souls: 780,
    attacks: [
      strike('cleave', { tempo: 1.2, reach: 2.19 }),
      specialActions.bash,
      strike('hook', { tempo: 1.1 }),
    ],
  },
});
