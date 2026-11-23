import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'ivory-proctor',
  name: '白塔の執行官',
  alias: 'バスティアン・ノール',
  reference: 'coat',
  tailoring: { front: 'foldedCollar', back: 'coatVents', hem: -0.08, hat: 1, cape: 0 },
  height: 1.83,
  shape: { width: 1.01, build: 1.13 },
  palette: { cloth: 0xc4bb9f, metal: 0x5e666c, trim: 0xa77e47, skin: 0xac785f },
  loadout: { armor: 'surcoat', head: 'cap', weapon: 'mace', offhand: 'heater' },
  combat: {
    hp: 325, ar: 64, speed: 2.38, pause: 1.05, souls: 540,
    attacks: [
      strike('cleave'),
      specialActions.bash,
      specialActions.hook,
    ],
  },
});
