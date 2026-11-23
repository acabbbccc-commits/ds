import { bolt, specialStrike } from '../combat.js';

export const specialActions = Object.freeze({
  kick: specialStrike('maneuver', 'kick'),
  cast: specialStrike('magic', 'cast', {
    label: '炉粉の投射', projectile: bolt(0xff8656, 7, .2, 9), reach: 7,
    effect: 'ember', reference: 'volcanicAsh',
  }),
});
