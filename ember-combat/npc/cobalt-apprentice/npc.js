import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'cobalt-apprentice',
  name: '青礫堂の書生',
  alias: 'エスカ・ソーン',
  reference: 'robe',
  tailoring: { front: 'trailingSleeves', back: 'stole', hem: -0.19, hat: 1, cape: 0 },
  height: 1.74,
  shape: { width: 0.89, build: 0.87 },
  palette: { cloth: 0x3d688d, metal: 0x3e4b62, trim: 0xa0c1d3, skin: 0xbd8d68 },
  loadout: { armor: 'robe', head: 'hood', weapon: 'wand', offhand: 'book' },
  combat: {
    hp: 195, ar: 59, speed: 2.71, pause: 0.97, souls: 470,
    attacks: [
      specialActions.cast,
      strike('thrust', { reach: 1.44 }),
      specialActions.kick,
    ],
  },
});
