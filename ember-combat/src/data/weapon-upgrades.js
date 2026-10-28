import { WEAPONS } from './combat.js';

// Balance tuning lives here: each level adds 10% of the weapon's base AR.
export const ATTACK_GAIN_PER_LEVEL = .10;
// The save wallet holds at most 1e12 souls; upgrades beyond this cannot be funded.
export const MAX_WEAPON_LEVEL = 34;
export function weaponAttack(weapon, level=1) {
  return Math.round(WEAPONS[weapon].ar*(1+ATTACK_GAIN_PER_LEVEL*(level-1)));
}
export function weaponUpgradeCost(level) { return 200*2**(level-1); }

export const POISE_GAIN_PER_LEVEL = .10;
export function weaponPoise(weapon, level=1, base=WEAPONS[weapon].poise) {
  return Math.round(base*(1+POISE_GAIN_PER_LEVEL*(level-1)));
}
