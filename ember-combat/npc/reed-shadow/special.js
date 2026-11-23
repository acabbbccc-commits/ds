import { specialStrike } from '../combat.js';

export const specialActions = Object.freeze({
  kick: specialStrike('maneuver', 'kick', { tempo: .83 }),
});
