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

Object.assign(WEAPON_ICONS,{
  blackKnightSword:`<path d="M38 3 46 13 33 45 19 41 29 12Z" fill="#514d43" stroke="#b6a180" stroke-width="2"/><path d="m38 8-13 32 7-3" fill="none" stroke="#87755e"/><path d="m13 37 3 9 26 7 6-6M28 48l-5 15" fill="none" stroke="#82704d" stroke-width="4"/><path d="m19 63 7 2" stroke="#c1a06a" stroke-width="4"/>`,
  balderSideSword:`<path d="m39 3 2 10-13 35-5-2 10-35Z" fill="#b9c3bc" stroke="#eee4c8"/><path d="m38 10-12 34" stroke="#75867f"/><path d="M15 40q14 3 24 12M26 47l-5 15" fill="none" stroke="#b68655" stroke-width="3"/><path d="M18 42q-6 12 5 13" fill="none" stroke="#cfad72" stroke-width="2"/><circle cx="20" cy="64" r="3" fill="#b68655"/>`,
  rapier:`<path d="M43 3 25 46l3 1Z" fill="#e8e5ce" stroke="#acbdb5"/><path d="M16 40q-3 14 12 15 14-2 8-10-7-6-20-5ZM28 48l-7 14" fill="none" stroke="#c8a66c" stroke-width="3"/><path d="M17 44q15-9 19 5M21 52l14-9" fill="none" stroke="#e4cc97"/><circle cx="20" cy="64" r="3" fill="#ae8759"/>`,
  heavyKnightMace:`<path d="m30 27-5 35" stroke="#6d7976" stroke-width="7"/><path d="m30 30-5 28" stroke="#bdc4b4" stroke-width="2"/><path d="m25 4 8 2 9 8 2 15-12 9-15-8-1-15Z" fill="#78857f" stroke="#c6cbbb" stroke-width="2"/><path d="m25 4-2 23 9 11 2-26-1-6M16 15l7 12 21 2M34 12l8 2" fill="none" stroke="#d2d6c4" stroke-width="2"/><path d="m20 62 10 1" stroke="#b6a581" stroke-width="4"/>`,
  heavyKnightGreatsword:`<path d="m31 3 13 5-10 37-15-4Z" fill="#929d96" stroke="#e0ddc4" stroke-width="2"/><path d="m35 8-9 32" stroke="#576b65" stroke-width="3"/><path d="m11 39 33 10M27 46l-5 16" stroke="#a89a73" stroke-width="5"/><path d="m17 62 9 2" stroke="#d4c49b" stroke-width="4"/>`,
  silverKnightSword:`<path d="m38 3 7 9-14 34-8-3 9-32Z" fill="#d5ded5" stroke="#fff0c8" stroke-width="1.5"/><path d="m38 9-11 33" stroke="#8baba3"/><path d="M13 38q3 12 13 9 10 8 18-1M27 48l-5 14" fill="none" stroke="#c5b17e" stroke-width="3"/><path d="M26 47 34 17" stroke="#ecebd6"/><circle cx="21" cy="64" r="3" fill="#ded0a2"/>`,
  silverKnightSpear:`<path d="m32 27-9 38" stroke="#9caea4" stroke-width="4"/><path d="m23 60 8-33" stroke="#e4d7af"/><path d="M40 2 45 19 32 33 24 28 28 12Z" fill="#d8e3d9" stroke="#fff0cd"/><path d="M40 2 30 29 28 12M30 29l15-10" fill="none" stroke="#91b1a8"/><path d="m22 26 16 8m-12 0 8 2m-9 2 8 2" stroke="#cab98b" stroke-width="2"/>`,
});

export function updateWeaponIcon(icon, weapon) {
  if (icon.dataset.weapon === weapon) return;
  icon.innerHTML = WEAPON_ICONS[weapon]||WEAPON_ICONS[WEAPONS[weapon].category];
  icon.dataset.weapon = weapon;
  icon.setAttribute('aria-label', WEAPONS[weapon].label);
}
