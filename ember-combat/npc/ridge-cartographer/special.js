import { bolt, specialStrike } from '../combat.js';

export const specialActions = Object.freeze({
  shoot: specialStrike('ranged', 'shoot', {
    projectile: bolt(0xc2d370, 16, .1, 14),
    effect: 'arrow', reference: 'archery',
  }),
  bash: specialStrike('maneuver', 'bash', { label: '弓柄の打ち払い' }),
  kick: specialStrike('maneuver', 'kick', { tempo: .84 }),
});
