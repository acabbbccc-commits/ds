import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'alley-peddler',
  name: '露店街の古物商',
  alias: 'セト・マーシュ',
  reference: 'apron',
  tailoring: { front: 'utilityPocket', back: 'beltTools', hem: -0.04, hat: 1, cape: 0 },
  height: 1.75,
  shape: { width: 0.96, build: 1.04 },
  palette: { cloth: 0x7a512e, metal: 0x5a3d32, trim: 0xbd9161, skin: 0xbd8d68 },
  loadout: { armor: 'apron', head: 'wrap', weapon: 'cleaver', offhand: 'none' },
  combat: {
    hp: 205, ar: 45, speed: 3.05, pause: 0.71, souls: 360,
    attacks: [
      strike('backcut', { tempo: .88 }),
      strike('slash', { reach: 1.49 }),
      specialActions.kick,
    ],
  },
});
