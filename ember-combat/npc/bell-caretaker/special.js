import { bolt, specialStrike } from '../combat.js';

export const specialActions = Object.freeze({
  cast: specialStrike('magic', 'cast', {
    projectile: bolt(0xd8bd77, 7.2), label: '鐘の残響',
    effect: 'ring', reference: 'bellRinging',
  }),
  bash: specialStrike('maneuver', 'bash', { label: '灯具の打ち払い', reach: 1.45 }),
});
