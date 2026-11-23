import { defineNpc } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'ridge-cartographer',
  name: '峠の測量士',
  alias: 'ティア・モーン',
  reference: 'cloak',
  tailoring: { front: 'surveyorBag', back: 'surveyRoll', hem: -0.04, hat: 0.92, cape: 0.42 },
  height: 1.71,
  shape: { width: 0.94, build: 0.95 },
  palette: { cloth: 0x7e843b, metal: 0x574d46, trim: 0xbd9461, skin: 0x714d41 },
  loadout: { armor: 'brigandine', head: 'widehat', weapon: 'bow', offhand: 'none' },
  combat: {
    hp: 239, ar: 55, speed: 3.29, pause: 0.77, souls: 540,
    attacks: [
      specialActions.shoot,
      specialActions.bash,
      specialActions.kick,
    ],
  },
});
