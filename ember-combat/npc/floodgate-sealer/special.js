import { bolt, specialStrike } from '../combat.js';

export const specialActions = Object.freeze({
  cast: specialStrike('magic', 'cast', {
    label: '水門の紋', projectile: bolt(0x74cde9, 9.3, .17, 12),
    effect: 'ring', reference: 'rippleTank',
  }),
});
