import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'pale-reliquary',
  name: '白石院の納骨守',
  alias: 'メア・ペル',
  reference: 'robe',
  tailoring: { front: 'splitStole', back: 'reliquary', hem: -0.12, hat: 1, cape: 0.57 },
  height: 1.67,
  shape: { width: 0.9, build: 0.89 },
  palette: { cloth: 0xa6a38e, metal: 0x52535c, trim: 0xdac28d, skin: 0x8d624e },
  loadout: { armor: 'vestment', head: 'coif', weapon: 'wand', offhand: 'book' },
  combat: {
    hp: 215, ar: 58, speed: 2.58, pause: 0.89, souls: 495,
    attacks: [
      specialActions.cast,
      strike('thrust', { reach: 1.43 }),
      specialActions.punch,
    ],
  },
});
