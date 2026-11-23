import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'bell-caretaker',
  name: '響鐘堂の守人',
  alias: 'エヴナ・フェン',
  reference: 'robe',
  tailoring: { front: 'embroideredBands', back: 'brooch', hem: -0.09, hat: 1, cape: 0.74 },
  height: 1.69,
  shape: { width: 0.91, build: 0.87 },
  palette: { cloth: 0x444e75, metal: 0x443d38, trim: 0xcbb582, skin: 0xcc9d81 },
  loadout: { armor: 'vestment', head: 'hood', weapon: 'staff', offhand: 'lantern' },
  combat: {
    hp: 190, ar: 50, speed: 2.5, pause: 1, souls: 430,
    attacks: [
      specialActions.cast,
      specialActions.bash,
      strike('thrust', { reach: 2.32 }),
    ],
  },
});
