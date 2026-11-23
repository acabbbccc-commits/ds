import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'basalt-retainer',
  name: '玄武岩砦の用人',
  alias: 'コル・セレン',
  reference: 'lamellar',
  tailoring: { front: 'shoulderLames', back: 'cords', hem: 0, hat: 1, cape: 0 },
  height: 1.89,
  shape: { width: 1.08, build: 1.13 },
  palette: { cloth: 0x593e49, metal: 0x586166, trim: 0xdc996e, skin: 0x714d41 },
  loadout: { armor: 'lamellar', head: 'crested', weapon: 'poleaxe', offhand: 'none' },
  combat: {
    hp: 395, ar: 76, speed: 3, pause: 0.94, souls: 710,
    attacks: [
      strike('slash', { reach: 2.25 }),
      specialActions.cleave,
      strike('hook', { reach: 2.38 }),
    ],
  },
});
