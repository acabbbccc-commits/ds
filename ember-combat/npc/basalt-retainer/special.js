import { specialStrike } from '../combat.js';

export const specialActions = Object.freeze({
  cleave: specialStrike('technique', 'cleave', { reach: 2.49 }),
});
