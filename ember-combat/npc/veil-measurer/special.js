import { bolt, specialStrike } from '../combat.js';

export const specialActions = Object.freeze({
  cast: specialStrike('magic', 'cast', {
    label: '星尺の光', projectile: bolt(0xc6a5fc, 11, .12, 13), reach: 11,
    effect: 'shard', reference: 'lightSpectrum',
  }),
  cleave: specialStrike('technique', 'cleave', { label: '星杖の叩き落とし', reach: 2.35 }),
});
