import { specialStrike } from '../combat.js';

export const specialActions = Object.freeze({
  bash: specialStrike('maneuver', 'bash', { label: '油灯の打ち払い' }),
});
