import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'pike-novice',
  name: '槍院の見習い',
  alias: 'ヴィル・オーツ',
  reference: 'coat',
  tailoring: { front: 'lapels', back: 'coatVents', hem: 0.04, hat: 0.92, cape: 0 },
  height: 1.86,
  shape: { width: 0.94, build: 0.97 },
  palette: { cloth: 0x526a4c, metal: 0x5d645e, trim: 0xc3aa6d, skin: 0xcc9d81 },
  loadout: { armor: 'surcoat', head: 'cap', weapon: 'spear', offhand: 'none' },
  combat: {
    hp: 250, ar: 57, speed: 3.07, pause: 0.78, souls: 510,
    attacks: [
      strike('thrust', { reach: 2.69, tempo: .92 }),
      strike('hook', { reach: 2.32 }),
      specialActions.kick,
    ],
  },
});
