import { bolt, specialStrike } from '../combat.js';

export const specialActions = Object.freeze({
  cast: specialStrike('magic', 'cast', {
    label: '封蝋の標', projectile: bolt(0x9faee9, 9.5, .12), damage: .84,
    effect: 'ring', reference: 'rippleTank',
  }),
});
