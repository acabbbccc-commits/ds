import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'bridge-hustler',
  name: '橋税の取り立て屋',
  alias: 'コーリン・トール',
  reference: 'shield',
  tailoring: { front: 'splitCoat', back: 'coatVents', hem: 0, hat: 1, cape: 0 },
  height: 1.82,
  shape: { width: 0.99, build: 1.02 },
  palette: { cloth: 0x6c552f, metal: 0x53534d, trim: 0xc59d68, skin: 0xb7846c },
  loadout: { armor: 'scout', head: 'bald', weapon: 'spear', offhand: 'buckler' },
  combat: {
    hp: 295, ar: 59, speed: 3.16, pause: 0.79, souls: 560,
    attacks: [
      strike('thrust', { reach: 2.58 }),
      specialActions.kick,
      specialActions.bash,
    ],
  },
});
