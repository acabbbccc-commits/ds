import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'floodgate-sealer',
  name: '水門の水紋師',
  alias: 'イル・サーン',
  reference: 'cloak',
  tailoring: { front: 'wadersCollar', back: 'brooch', hem: -0.06, hat: 1, cape: 0.81 },
  height: 1.83,
  shape: { width: 0.95, build: 0.96 },
  palette: { cloth: 0x42788b, metal: 0x4d6168, trim: 0xa2c5b9, skin: 0xcc9d81 },
  loadout: { armor: 'vestment', head: 'mask', weapon: 'staff', offhand: 'book' },
  combat: {
    hp: 328, ar: 67, speed: 2.67, pause: 0.88, souls: 660,
    attacks: [
      specialActions.cast,
      strike('thrust', { reach: 2.42 }),
      strike('hook', { reach: 2.14 }),
    ],
  },
});
