import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'copper-vanguard',
  name: '赤銅の先駆兵',
  alias: 'マレク・ヴァー',
  reference: 'helmet',
  tailoring: { front: 'nape', back: 'neckPlates', hem: 0, hat: 1, cape: 0 },
  height: 1.9,
  shape: { width: 1.03, build: 1 },
  palette: { cloth: 0x713b43, metal: 0x76645b, trim: 0xe1ad5e, skin: 0x714d41 },
  loadout: { armor: 'lamellar', head: 'crested', weapon: 'spear', offhand: 'round' },
  combat: {
    hp: 335, ar: 66, speed: 2.9, pause: 0.93, souls: 580,
    attacks: [
      strike('thrust', { reach: 2.65 }),
      specialActions.bash,
      specialActions.hook,
    ],
  },
});
