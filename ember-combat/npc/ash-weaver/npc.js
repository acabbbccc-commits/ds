import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'ash-weaver',
  name: '燻灰の織り手',
  alias: 'ミエル・アンバー',
  reference: 'robe',
  tailoring: { front: 'veil', back: 'stole', hem: -0.16, hat: 1, cape: 0.91 },
  height: 1.72,
  shape: { width: 0.89, build: 0.88 },
  palette: { cloth: 0x79404c, metal: 0x604b48, trim: 0xe2946c, skin: 0x8d624e },
  loadout: { armor: 'vestment', head: 'mask', weapon: 'staff', offhand: 'none' },
  combat: {
    hp: 275, ar: 69, speed: 2.67, pause: 1.09, souls: 650,
    attacks: [
      specialActions.cast,
      strike('hook', { reach: 2.15 }),
      strike('thrust', { reach: 2.4 }),
    ],
  },
});
