import { bolt, specialStrike } from '../combat.js';

export const specialActions = Object.freeze({
  cast: specialStrike('magic', 'cast', {
    projectile: bolt(0x68bbf6, 10, .12), label: '青礫弾',
    effect: 'shard', reference: 'lightSpectrum',
  }),
  kick: specialStrike('maneuver', 'kick', { damage: .61 }),
});
