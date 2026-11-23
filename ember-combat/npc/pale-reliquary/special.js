import { bolt, specialStrike } from '../combat.js';

export const specialActions = Object.freeze({
  cast: specialStrike('magic', 'cast', {
    label: '白石の環', projectile: bolt(0xe4e7a4, 8, .18),
    effect: 'ring', reference: 'rippleTank',
  }),
  punch: specialStrike('maneuver', 'punch', { label: '掌の打ち払い' }),
});
