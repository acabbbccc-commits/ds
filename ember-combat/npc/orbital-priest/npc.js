import { defineNpc } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'orbital-priest',
  name: '環天台の司祭',
  alias: 'オルヌ・ポール',
  reference: 'hat',
  tailoring: { front: 'orbitalHat', back: 'quiver', hem: -0.19, hat: 1.28, cape: 0 },
  height: 1.99,
  shape: { width: 0.9, build: 0.94 },
  palette: { cloth: 0x4d527a, metal: 0x5d5d72, trim: 0xb5aec0, skin: 0xa67c68 },
  loadout: { armor: 'robe', head: 'cap', weapon: 'bow', offhand: 'none' },
  combat: {
    hp: 340, ar: 72, speed: 2.98, pause: 0.77, souls: 690,
    attacks: [
      specialActions.shoot,
      specialActions.bash,
      specialActions.kick,
    ],
  },
});
