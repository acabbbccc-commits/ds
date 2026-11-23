import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'anvil-foreman',
  name: '炉場の職長',
  alias: 'エラン・バロウ',
  reference: 'hammer',
  tailoring: { front: 'crossStraps', back: 'hammerLoop', hem: -0.1, hat: 1, cape: 0 },
  height: 1.94,
  shape: { width: 1.14, build: 1.19 },
  palette: { cloth: 0x3c5853, metal: 0x514137, trim: 0xe1ac72, skin: 0xcc9d81 },
  loadout: { armor: 'apron', head: 'bald', weapon: 'hammer', offhand: 'none' },
  combat: {
    hp: 385, ar: 75, speed: 2.41, pause: 1.05, souls: 660,
    attacks: [
      strike('cleave', { reach: 2.1 }),
      specialActions.hook,
      specialActions.kick,
    ],
  },
});
