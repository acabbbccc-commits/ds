import { specialStrike } from '../combat.js';

export const specialActions = Object.freeze({
  punch: specialStrike('maneuver', 'punch', { reach: 1.6, label: '前腕の打ち払い' }),
});
