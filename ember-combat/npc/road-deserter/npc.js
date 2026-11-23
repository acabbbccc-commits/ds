import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'road-deserter',
  name: '街道の脱走兵',
  alias: 'ヴァロ・リード',
  reference: 'cloak',
  tailoring: { front: 'tornHem', back: 'split', hem: -0.04, hat: 1, cape: 0.82 },
  height: 1.8,
  shape: { width: 0.97, build: 1.04 },
  palette: { cloth: 0x766b52, metal: 0x545a58, trim: 0xb99573, skin: 0x8d624e },
  loadout: { armor: 'brigandine', head: 'coif', weapon: 'axe', offhand: 'buckler' },
  combat: {
    hp: 230, ar: 49, speed: 2.83, pause: 0.75, souls: 400,
    attacks: [
      strike('hook'),
      strike('backcut'),
      specialActions.cleave,
    ],
  },
});
