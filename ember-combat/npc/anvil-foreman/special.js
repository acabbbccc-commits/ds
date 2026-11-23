import { specialStrike } from '../combat.js';

export const specialActions = Object.freeze({
  hook: specialStrike('technique', 'hook', { label: '槌の振り上げ' }),
  kick: specialStrike('maneuver', 'kick', { damage: 1.07 }),
});
