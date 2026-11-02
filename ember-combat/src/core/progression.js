import { validateActorEquipment } from '../combat/equipment-validation.js';
import { WEAPONS } from '../data/weapons.js';
import {
  MAX_WEAPON_LEVEL,
  weaponUpgradeCost
} from '../data/weapon-upgrades.js';
import {
  ARMOR_SETS,
  RINGS
} from '../data/equipment.js';
import {
  MAX_SOULS,
  PROGRESS_KEY,
  isProgressInteger,
  levelForAttributes,
  statsForAttributes
} from '../data/progression.js';
import {
  createInitialProgress,
  applySavedProgress
} from './progress-data.js';
import { quoteAttributeAllocation } from './level-allocation.js';
export {
  PROGRESS_KEY,
  ATTRIBUTES,
  emptyAllocation,
  levelCost
} from '../data/progression.js';

function validateSavedLoadout(armorId, phase) {
  validateActorEquipment({
    type: 'player',
    weapon: 'sword',
    shield: 'kite',
    armorSet: armorId
  }, { phase });
}

export class Progression {
  constructor(storage, legacy = {}) {
    this.storage = storage;
    this.saveError = false;
    this.data = createInitialProgress(legacy);
    try {
      const saved = JSON.parse(storage?.getItem(PROGRESS_KEY) || 'null');
      applySavedProgress(this.data, saved);
    } catch {
      this.saveError = true;
    }
    validateSavedLoadout(this.data.armor, 'save-restore');
  }
  get level() {
    return levelForAttributes(this.data.attributes);
  }
  upgradeWeapon(weaponId) {
    if (!Object.hasOwn(WEAPONS, weaponId)) {
      return false;
    }
    const currentLevel = this.data.weaponLevels[weaponId];
    const upgradeCost = weaponUpgradeCost(currentLevel);
    if (currentLevel >= MAX_WEAPON_LEVEL || this.data.souls < upgradeCost) {
      return false;
    }
    this.data.souls -= upgradeCost;
    this.data.weaponLevels[weaponId]++;
    this.save();
    return true;
  }
  stats(attributes = this.data.attributes) {
    return statsForAttributes(attributes);
  }
  save() {
    try {
      if (!this.storage) {
        throw new Error('Storage unavailable');
      }
      this.storage.setItem(PROGRESS_KEY, JSON.stringify(this.data));
      this.saveError = false;
    } catch {
      this.saveError = true;
    }
  }
  earn(amount) {
    if (!isProgressInteger(amount) || amount === 0) {
      return;
    }
    this.data.souls = Math.min(MAX_SOULS, this.data.souls + amount);
    this.save();
  }
  quote(plan) {
    return quoteAttributeAllocation(this.data.attributes, this.data.souls, plan);
  }
  levelUp(plan) {
    const allocationQuote = this.quote(plan);
    if (!allocationQuote?.affordable || !allocationQuote.points) {
      return false;
    }
    this.data.souls -= allocationQuote.cost;
    this.data.attributes = allocationQuote.attributes;
    this.save();
    return true;
  }
  buyArmor(armorId) {
    const armor = Object.hasOwn(ARMOR_SETS, armorId) && ARMOR_SETS[armorId];
    if (!armor || armor.price === null || this.data.ownedArmor.includes(armorId) || this.data.souls < armor.price) {
      return false;
    }
    this.data.souls -= armor.price;
    this.data.ownedArmor.push(armorId);
    this.save();
    return true;
  }
  equip(armorId, ringId) {
    if (!this.data.ownedArmor.includes(armorId) || !Object.hasOwn(RINGS, ringId)) {
      return false;
    }
    validateSavedLoadout(armorId, 'save-equip');
    this.data.armor = armorId;
    this.data.ring = ringId;
    this.save();
    return true;
  }
}
