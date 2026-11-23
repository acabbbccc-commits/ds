import { specialStrike } from '../combat.js';

export const specialActions = Object.freeze({
  bash: specialStrike('maneuver', 'bash'),
  hook: specialStrike('technique', 'hook', { reach: 2.35, label: '長槍の薙ぎ払い' }),
});
