import { bolt, specialStrike } from '../combat.js';

export const specialActions = Object.freeze({
  cast: specialStrike('magic', 'cast', {
    label: '錫冠の灯', windup: 1.03, projectile: bolt(0xffbe77, 7, .25, 14), reach: 11,
    effect: 'ember', reference: 'lightSpectrum',
  }),
  bash: specialStrike('maneuver', 'bash', { label: '聖灯の払い' }),
});
