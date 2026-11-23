import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'cairn-bearer',
  name: '記念碑の担い手',
  alias: 'ドーラン・クレイ',
  reference: 'cloak',
  tailoring: { front: 'torc', back: 'broad', hem: 0, hat: 1, cape: 0.9 },
  height: 1.92,
  shape: { width: 1.1, build: 1.18 },
  palette: { cloth: 0x4f6781, metal: 0x64686c, trim: 0xb7a27e, skin: 0xac785f },
  loadout: { armor: 'brigandine', head: 'coif', weapon: 'hammer', offhand: 'round' },
  combat: {
    hp: 380, ar: 69, speed: 2.45, pause: 0.92, souls: 675,
    attacks: [
      specialActions.bash,
      strike('cleave', { reach: 2.15 }),
      specialActions.backcut,
    ],
  },
});
