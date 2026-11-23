import { specialStrike } from '../combat.js';

export const specialActions = Object.freeze({
  bash: specialStrike('maneuver', 'bash', { damage: .89 }),
  hook: specialStrike('technique', 'hook', { label: '錘の横振り' }),
});
