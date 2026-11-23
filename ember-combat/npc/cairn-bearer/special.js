import { specialStrike } from '../combat.js';

export const specialActions = Object.freeze({
  bash: specialStrike('maneuver', 'bash', { damage: .94 }),
  backcut: specialStrike('technique', 'backcut', { label: '槌の返し打ち' }),
});
