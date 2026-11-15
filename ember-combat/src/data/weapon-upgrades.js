import { WEAPONS } from './combat.js';
export const ATTACK_GAIN_PER_LEVEL = 0.1;
export const MAX_WEAPON_LEVEL = 34;

export function weaponAttack(weapon, level = 1) {
  if (!Object.hasOwn(WEAPONS, weapon)) throw new RangeError(`Unknown weapon: ${weapon}`);
  return Number((WEAPONS[weapon].ar * (1 + ATTACK_GAIN_PER_LEVEL * (Math.max(1, Math.min(MAX_WEAPON_LEVEL, level)) - 1))).toFixed(6));
}

export function weaponUpgradeCost(level) {
  return 200 * 2 ** (level - 1);
}
export const POISE_GAIN_PER_LEVEL = 0.1;

export function weaponPoise(weapon, level = 1, base = WEAPONS[weapon].poise) {
  return Math.round(base * (1 + POISE_GAIN_PER_LEVEL * (level - 1)));
}
