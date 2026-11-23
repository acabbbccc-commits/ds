import { WEAPONS } from '../data/weapons.js';
import { MAX_WEAPON_LEVEL } from '../data/weapon-upgrades.js';
import {
  ARMOR_SETS,
  RINGS
} from '../data/equipment.js';
import {
  ATTRIBUTES,
  SAVE_VERSION,
  FIRST_WEAPON_LEVEL,
  STARTING_ARMOR_IDS,
  emptyAllocation,
  isProgressInteger
} from '../data/progression.js';

export function createInitialProgress(legacy = {}) {
  return {
    version: SAVE_VERSION,
    souls: 0,
    attributes: emptyAllocation(),
    ownedArmor: [...STARTING_ARMOR_IDS],
    armor: 'knight',
    ring: Object.hasOwn(RINGS, legacy.ring) ? legacy.ring : 'none',
    weaponLevels: Object.fromEntries(Object.keys(WEAPONS).map(weaponId => [weaponId, FIRST_WEAPON_LEVEL]))
  };
}

function restoreWeaponLevels(progress, saved) {
  for (const weaponId of Object.keys(WEAPONS)) {
    const savedLevel = saved.weaponLevels?.[weaponId];
    if (isProgressInteger(savedLevel, MAX_WEAPON_LEVEL) && savedLevel >= FIRST_WEAPON_LEVEL) {
      progress.weaponLevels[weaponId] = savedLevel;
    }
  }
}

function restoreAttributes(progress, saved) {
  for (const [attributeName, definition] of Object.entries(ATTRIBUTES)) {
    const savedPoints = saved.attributes?.[attributeName];
    if (isProgressInteger(savedPoints, definition.cap)) {
      progress.attributes[attributeName] = savedPoints;
    }
  }
}

function restoreEquipment(progress, saved) {
  const savedArmorIds = Array.isArray(saved.ownedArmor) ? saved.ownedArmor.filter(armorId => Object.hasOwn(ARMOR_SETS, armorId)) : [];
  progress.ownedArmor = [...new Set([
      ...STARTING_ARMOR_IDS,
      ...savedArmorIds
    ])];
  if (progress.ownedArmor.includes(saved.armor)) {
    progress.armor = saved.armor;
  }
  if (Object.hasOwn(RINGS, saved.ring)) {
    progress.ring = saved.ring;
  }
}

export function applySavedProgress(progress, saved) {
  if (saved?.version !== SAVE_VERSION) {
    return;
  }
  restoreWeaponLevels(progress, saved);
  if (isProgressInteger(saved.souls)) {
    progress.souls = saved.souls;
  }
  restoreAttributes(progress, saved);
  restoreEquipment(progress, saved);
  if (saved.comboParts && typeof saved.comboParts === 'object') progress.comboParts = saved.comboParts;
}
