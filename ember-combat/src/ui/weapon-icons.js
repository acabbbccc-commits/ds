import { WEAPONS } from '../data/combat.js';

// Match the equipment slot's 60 × 70 viewBox and existing metal / leather palette.
export const WEAPON_ICONS = {
  sword: `<path d="m32 4 4 8-6 35-5-1 3-35Z" fill="#d0d1bf" stroke="#eeedda"/><path d="m31 12-4 31" stroke="#8e9b96"/><path d="m14 43 27 5M26 47l-3 14" stroke="#ae976d" stroke-width="4"/><path d="m20 62 6 1" stroke="#d0bd91" stroke-width="3"/>`,
  axe: `<path d="m33 12-9 49" stroke="#8f6847" stroke-width="6"/><path d="m33 12-9 49" stroke="#c1a27b" stroke-width="2"/><path d="M31 14q-10 2-17-5L8 31q12 7 20-1l9-1 2-11Z" fill="#aeb8b0" stroke="#e0deca" stroke-width="2"/><path d="M14 10 8 31m22-15-4 14" stroke="#77857e" stroke-width="2"/><path d="m21 59 6 1" stroke="#b8ac8e" stroke-width="3"/>`,
  curved: `<path d="M46 5q4 24-22 43l-5-5Q40 24 46 5Z" fill="#d0d1bf" stroke="#eeedda"/><path d="M43 17Q38 34 23 44" fill="none" stroke="#8e9b96"/><path d="m14 38 16 14M21 47l-9 12" stroke="#ae976d" stroke-width="4"/><path d="M13 41Q1 53 12 60" fill="none" stroke="#c7b789" stroke-width="2"/>`,
  mace: `<path d="m30 29-3 31" stroke="#8f6847" stroke-width="6"/><path d="m30 30-3 29" stroke="#c3aa83" stroke-width="2"/><path d="m23 8 8-3 10 8 2 15-9 9-13-5-4-14Z" fill="#89958f" stroke="#d2d4c0" stroke-width="2"/><path d="m23 8 2 21 9 8-1-26-2-6m2 6 8 2M17 18l8 11 18-1" fill="none" stroke="#bcc4b6" stroke-width="2"/><path d="m24 60 6 1" stroke="#b8ac8e" stroke-width="4"/>`,
  dagger: `<path d="m37 17 2 13-13 16-5-4 10-20Z" fill="#d0d1bf" stroke="#eeedda"/><path d="m35 24-11 18" stroke="#8e9b96"/><path d="m16 38 17 12M24 46l-9 12" stroke="#ae976d" stroke-width="4"/><path d="m12 57 5 4" stroke="#d0bd91" stroke-width="3"/>`,
  spear: `<path d="m32 24-8 39" stroke="#8f6847" stroke-width="4"/><path d="m32 24-8 39" stroke="#c1a27b" stroke-width="1"/><path d="m37 3 6 15-12 14-5-3 1-17Z" fill="#c5ccbf" stroke="#eeedda"/><path d="m37 3-8 26" stroke="#8e9b96"/><path d="m27 30 6 1m-7 3 6 1" stroke="#b8ac8e" stroke-width="3"/>`,
  greatsword: `<path d="m35 3 7 9-10 34-10-3 7-33Z" fill="#b9c4ba" stroke="#eeedda" stroke-width="1.5"/><path d="m35 9-9 33" stroke="#80918b" stroke-width="2"/><path d="m12 39 3 5 26 7 5-3M26 48l-4 14" fill="none" stroke="#ae976d" stroke-width="4"/><path d="m18 61 7 2" stroke="#d0bd91" stroke-width="4"/>`,
};

export function updateWeaponIcon(icon, weapon) {
  if (icon.dataset.weapon === weapon) return;
  icon.innerHTML = WEAPON_ICONS[weapon];
  icon.dataset.weapon = weapon;
  icon.setAttribute('aria-label', WEAPONS[weapon].label);
}
