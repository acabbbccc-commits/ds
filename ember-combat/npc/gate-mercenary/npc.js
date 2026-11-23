import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'gate-mercenary',
  name: '石門の傭兵',
  alias: 'ヘルム・ゴーア',
  reference: 'helmet',
  tailoring: { front: 'gorget', back: 'neckPlates', hem: 0, hat: 1, cape: 0 },
  height: 2.02,
  shape: { width: 1.19, build: 1.27 },
  palette: { cloth: 0x39504c, metal: 0x626b68, trim: 0xc2b18e, skin: 0xcc9d81 },
  loadout: { armor: 'segmented', head: 'barred', weapon: 'poleaxe', offhand: 'tower' },
  combat: {
    hp: 490, ar: 82, speed: 2.23, pause: 1.16, souls: 820,
    attacks: [
      strike('cleave', { windup: .94, reach: 2.6 }),
      strike('thrust', { reach: 2.82 }),
      specialActions.bash,
    ],
  },
});
