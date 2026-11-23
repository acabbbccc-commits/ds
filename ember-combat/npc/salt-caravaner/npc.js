import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'salt-caravaner',
  name: '岩塩隊商の道案内',
  alias: 'シグ・タラー',
  reference: 'lamellar',
  tailoring: { front: 'hipLames', back: 'cords', hem: 0, hat: 1, cape: 0 },
  height: 1.82,
  shape: { width: 0.98, build: 0.96 },
  palette: { cloth: 0x386a75, metal: 0x585a53, trim: 0xdfac67, skin: 0xb7846c },
  loadout: { armor: 'scout', head: 'wrap', weapon: 'saber', offhand: 'round' },
  combat: {
    hp: 295, ar: 60, speed: 3.25, pause: 0.76, souls: 565,
    attacks: [
      strike('slash'),
      strike('backcut', { tempo: .83 }),
      specialActions.bash,
    ],
  },
});
