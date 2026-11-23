import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'drain-smuggler',
  name: '排水路の運び屋',
  alias: 'ノア・ヴェク',
  reference: 'cloak',
  tailoring: { front: 'throatWrap', back: 'rolled', hem: -0.06, hat: 1, cape: 0.37 },
  height: 1.65,
  shape: { width: 0.91, build: 0.86 },
  palette: { cloth: 0x334c49, metal: 0x4c4b43, trim: 0x84b1ab, skin: 0xa67c68 },
  loadout: { armor: 'scout', head: 'mask', weapon: 'dagger', offhand: 'buckler' },
  combat: {
    hp: 185, ar: 49, speed: 3.63, pause: 0.58, souls: 450,
    attacks: [
      strike('thrust', { reach: 1.43, tempo: .84 }),
      strike('backcut', { reach: 1.31 }),
      specialActions.bash,
    ],
  },
});
