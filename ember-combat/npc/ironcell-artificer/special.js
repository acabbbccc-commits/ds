import { bolt, specialStrike } from '../combat.js';

export const specialActions = Object.freeze({
  backcut: specialStrike('technique', 'backcut', { label: '金床槌の返し打ち' }),
  cast: specialStrike('magic', 'cast', {
    label: '鉄砂の粒', projectile: bolt(0xc4b9ec, 9.8, .14, 10), reach: 8,
    effect: 'shard', reference: 'ferrofluid',
  }),
});
