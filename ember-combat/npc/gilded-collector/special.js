import { specialStrike } from '../combat.js';

export const specialActions = Object.freeze({
  hook: specialStrike('technique', 'hook', { tempo: .89 }),
});
