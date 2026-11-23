import { defineNpc, strike } from '../combat.js';
import { specialActions } from './special.js';

export default defineNpc({
  id: 'frost-ornith',
  name: '霜嶺の鳥人狩人',
  alias: 'ネーヴェ・スコル',
  reference: 'cloak',
  tailoring: { front: 'plumage', back: 'feathers', hem: -0.07, hat: 1, cape: 0.78 },
  height: 2.12,
  shape: { width: 1.03, build: 0.98 },
  palette: { cloth: 0x817e99, metal: 0x748997, trim: 0xd7c5a7, skin: 0x714d41 },
  loadout: { armor: 'scout', head: 'avian', weapon: 'poleaxe', offhand: 'none' },
  combat: {
    hp: 490, ar: 82, speed: 3.19, pause: 0.82, souls: 920,
    attacks: [
      strike('hook', { reach: 2.46 }),
      specialActions.cleave,
      strike('thrust', { reach: 2.84, tempo: .9 }),
    ],
  },
});
