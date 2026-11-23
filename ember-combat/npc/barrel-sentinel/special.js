import { specialStrike } from '../combat.js';

export const specialActions = Object.freeze({
  bash: specialStrike('maneuver', 'bash', { damage: .97 }),
});
