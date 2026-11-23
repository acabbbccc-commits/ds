import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'bone-tinsmith',
  name: '白骨の錫細工師',
  alias: 'グラウ・ティン',
  reference: 'apron',
  tailoring: { front: 'ribBuckle', back: 'utility', hem: -0.03, hat: 1, cape: 0 },
  height: 1.74,
  shape: { width: 0.89, build: 0.9 },
  palette: { cloth: 0x686b50, metal: 0x5a5146, trim: 0xb7aa88, skin: 0xa67c68 },
  loadout: { armor: 'apron', head: 'skull', weapon: 'mace', offhand: 'lantern' },
  combat: {
    hp: 310, ar: 64, speed: 2.71, pause: 0.87, souls: 590,
    attacks: [
      strike('cleave', { tempo: .91 }),
      specialActions.bash,
      strike('hook', { tempo: 1.09 }),
    ],
  },
});
