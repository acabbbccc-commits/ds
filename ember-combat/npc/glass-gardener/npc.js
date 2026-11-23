import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'glass-gardener',
  name: '硝子庭の園丁',
  alias: 'セラ・ウィックス',
  reference: 'robe',
  tailoring: { front: 'gardenSleeve', back: 'utility', hem: -0.18, hat: 1, cape: 0 },
  height: 1.64,
  shape: { width: 0.89, build: 0.85 },
  palette: { cloth: 0x719186, metal: 0x555b67, trim: 0xd6ba9c, skin: 0x714d41 },
  loadout: { armor: 'robe', head: 'circlet', weapon: 'crook', offhand: 'none' },
  combat: {
    hp: 222, ar: 58, speed: 2.9, pause: 0.88, souls: 525,
    attacks: [
      specialActions.cast,
      strike('hook', { reach: 2.17 }),
      strike('thrust', { reach: 2.29 }),
    ],
  },
});
