import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'gilded-collector',
  name: '金庫街の取立人',
  alias: 'イヴォ・レン',
  reference: 'plate',
  tailoring: { front: 'ribbedPlate', back: 'metalRidge', hem: 0, hat: 1, cape: 0 },
  height: 1.87,
  shape: { width: 0.99, build: 1.02 },
  palette: { cloth: 0x484166, metal: 0x60596a, trim: 0xd3a956, skin: 0xb7846c },
  loadout: { armor: 'plate', head: 'crested', weapon: 'saber', offhand: 'parryBlade' },
  combat: {
    hp: 340, ar: 68, speed: 3.17, pause: 0.77, souls: 650,
    attacks: [
      specialActions.hook,
      strike('backcut'),
      strike('thrust', { reach: 1.9 }),
    ],
  },
});
