import { PLAYER_BALANCE } from './combat-balance.js';
import { PLAYER } from './combat.js';
export const PROGRESS_KEY = 'ember-progress';
export const SAVE_VERSION = 1;
export const MAX_SOULS = 1000000000000;
export const FIRST_WEAPON_LEVEL = 1;
export const STARTING_ARMOR_IDS = Object.freeze(['knight', 'havel']);
export const ATTRIBUTES = {
  vitality: {
    label: 'HP最大値',
    base: PLAYER.hp,
    gain: PLAYER_BALANCE.hpPerLevel,
    cap: 99,
    unit: 'HP'
  },
  endurance: {
    label: '持久力最大値',
    base: PLAYER.stamina,
    gain: 5,
    cap: 13,
    unit: 'ST'
  },
  estus: {
    label: 'エスト瓶回復量',
    base: PLAYER_BALANCE.estusHeal,
    gain: PLAYER_BALANCE.estusPerLevel,
    cap: 20,
    unit: 'HP / 本'
  }
};

export function emptyAllocation() {
  return Object.fromEntries(Object.keys(ATTRIBUTES).map(attributeName => [attributeName, 0]));
}

export function levelCost(level) {
  const spentLevels = level - 1;
  return 100 + 45 * spentLevels + 5 * spentLevels * spentLevels;
}

export function levelForAttributes(attributes) {
  return 1 + Object.keys(ATTRIBUTES).reduce((spentPoints, attributeName) => spentPoints + attributes[attributeName], 0);
}

export function statsForAttributes(attributes) {
  return {
    maxHp: ATTRIBUTES.vitality.base + attributes.vitality * ATTRIBUTES.vitality.gain,
    maxStamina: ATTRIBUTES.endurance.base + attributes.endurance * ATTRIBUTES.endurance.gain,
    estusHeal: ATTRIBUTES.estus.base + attributes.estus * ATTRIBUTES.estus.gain
  };
}

export function isProgressInteger(value, maximum = MAX_SOULS) {
  return Number.isSafeInteger(value) && value >= 0 && value <= maximum;
}
