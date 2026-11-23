import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'reed-shadow',
  name: '葦原の斥候',
  alias: 'イサ・ニム',
  reference: 'cloak',
  tailoring: { front: 'highCollar', back: 'split', hem: -0.06, hat: 1, cape: 0.63 },
  height: 1.66,
  shape: { width: 0.85, build: 0.85 },
  palette: { cloth: 0x424664, metal: 0x44474f, trim: 0x9eaaae, skin: 0xbd8d68 },
  loadout: { armor: 'scout', head: 'mask', weapon: 'dagger', offhand: 'parryBlade' },
  combat: {
    hp: 205, ar: 65, speed: 3.86, pause: 0.55, souls: 620,
    attacks: [
      strike('backcut', { reach: 1.46, tempo: .76 }),
      strike('thrust', { reach: 1.52, tempo: .81 }),
      specialActions.kick,
    ],
  },
});
