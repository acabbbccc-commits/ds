import { bolt, specialStrike } from '../combat.js';

export const specialActions = Object.freeze({
  cast: specialStrike('magic', 'cast', {
    label: '硝子の種', projectile: bolt(0x7be0cb, 8.3, .13),
    effect: 'shard', reference: 'lightSpectrum',
  }),
});
