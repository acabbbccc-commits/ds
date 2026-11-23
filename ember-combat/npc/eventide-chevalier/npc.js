import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'eventide-chevalier',
  name: '薄暮城の近衛',
  alias: 'エルダ・ナイト',
  reference: 'helmet',
  tailoring: { front: 'pointedNape', back: 'neckPlates', hem: 0, hat: 1, cape: 0 },
  height: 1.83,
  shape: { width: 0.96, build: 1.05 },
  palette: { cloth: 0x644d68, metal: 0x566179, trim: 0xceb889, skin: 0xb7846c },
  loadout: { armor: 'plate', head: 'barred', weapon: 'rapier', offhand: 'heater' },
  combat: {
    hp: 370, ar: 71, speed: 3.19, pause: 0.81, souls: 720,
    attacks: [
      strike('thrust', { reach: 2.33, tempo: .82 }),
      strike('backcut', { tempo: .86 }),
      specialActions.bash,
    ],
  },
});
