import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'dawn-regent',
  name: '錫冠の摂政',
  alias: 'アリヤ・カーン',
  reference: 'court',
  tailoring: { front: 'courtSleeves', back: 'courtTrain', hem: -0.26, hat: 1, cape: 0.84 },
  height: 2.28,
  shape: { width: 1.01, build: 1.13 },
  palette: { cloth: 0x835c69, metal: 0x75645b, trim: 0xe7bd77, skin: 0xbd8d68 },
  loadout: { armor: 'vestment', head: 'circlet', weapon: 'staff', offhand: 'lantern' },
  combat: {
    hp: 475, ar: 78, speed: 2.39, pause: 1.12, souls: 860,
    attacks: [
      specialActions.cast,
      strike('cleave', { reach: 2.61, damage: 1.35 }),
      specialActions.bash,
    ],
  },
});
