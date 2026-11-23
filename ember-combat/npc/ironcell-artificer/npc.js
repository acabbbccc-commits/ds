import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'ironcell-artificer',
  name: '鉄房の調律師',
  alias: 'リク・ナッシャー',
  reference: 'apron',
  tailoring: { front: 'bronzeFasteners', back: 'beltTools', hem: -0.08, hat: 1, cape: 0 },
  height: 1.73,
  shape: { width: 0.97, build: 1.04 },
  palette: { cloth: 0x5e6481, metal: 0x646274, trim: 0xb9a992, skin: 0xac785f },
  loadout: { armor: 'apron', head: 'wrap', weapon: 'hammer', offhand: 'book' },
  combat: {
    hp: 280, ar: 62, speed: 2.9, pause: 0.84, souls: 565,
    attacks: [
      strike('cleave', { tempo: .85 }),
      specialActions.backcut,
      specialActions.cast,
    ],
  },
});
