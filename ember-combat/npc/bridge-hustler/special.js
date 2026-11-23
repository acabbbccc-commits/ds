import { specialStrike } from '../combat.js';

export const specialActions = Object.freeze({
  kick: specialStrike('maneuver', 'kick', { tempo: .86, advance: .51 }),
  bash: specialStrike('maneuver', 'bash'),
});
