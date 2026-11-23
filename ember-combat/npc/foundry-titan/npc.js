import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'foundry-titan',
  name: '鋳造塔の大工頭',
  alias: 'ブロック・ヘルダー',
  reference: 'hammer',
  tailoring: { front: 'leatherBib', back: 'hammerLoop', hem: -0.16, hat: 1, cape: 0 },
  height: 2.48,
  shape: { width: 1.32, build: 1.31 },
  palette: { cloth: 0x8b583a, metal: 0x6c6157, trim: 0xe5b179, skin: 0x8d624e },
  loadout: { armor: 'apron', head: 'bald', weapon: 'maul', offhand: 'none' },
  combat: {
    hp: 610, ar: 89, speed: 2.13, pause: 1.21, souls: 990,
    attacks: [
      strike('cleave', { reach: 2.68, windup: 1.03 }),
      strike('hook', { reach: 2.6, damage: 1.27 }),
      specialActions.punch,
    ],
  },
});
