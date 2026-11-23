import { bolt, specialStrike } from '../combat.js';

export const specialActions = Object.freeze({
  shoot: specialStrike('ranged', 'shoot', {
    label: '白輪の矢', projectile: bolt(0xbac7fd, 18, .1, 14), reach: 11,
    effect: 'arrow', reference: 'archery',
  }),
  bash: specialStrike('maneuver', 'bash', { label: '弓の払撃' }),
  kick: specialStrike('maneuver', 'kick', { damage: .91 }),
});
