import { bolt, specialStrike } from '../combat.js';

export const specialActions = Object.freeze({
  cast: specialStrike('magic', 'cast', {
    label: '燻灰の球', projectile: bolt(0xff7152, 6.4, .22, 12),
    effect: 'ember', reference: 'volcanicAsh',
  }),
});
