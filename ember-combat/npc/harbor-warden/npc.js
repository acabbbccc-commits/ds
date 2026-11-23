import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'harbor-warden',
  name: '港門の番人',
  alias: 'ミロ・ヴェイル',
  reference: 'plate',
  tailoring: { front: 'elbowPlates', back: 'riveted', hem: 0, hat: 1, cape: 0.64 },
  height: 1.85,
  shape: { width: 1.03, build: 1.02 },
  palette: { cloth: 0x31586a, metal: 0x424f58, trim: 0xc3a66e, skin: 0xb7846c },
  loadout: { armor: 'plate', head: 'barred', weapon: 'sword', offhand: 'heater' },
  combat: {
    hp: 300, ar: 62, speed: 2.65, pause: 0.9, souls: 520,
    attacks: [
      strike('slash'),
      specialActions.bash,
      strike('thrust', { tempo: 1.12 }),
    ],
  },
});
