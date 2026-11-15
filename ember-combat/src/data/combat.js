import { ENEMY_HP, PLAYER_BALANCE } from './combat-balance.js';
import { KNIGHT_ENEMIES } from './knights.js';
export const FRAME = 1 / 30;
export const PARRY = {
  start: 0.5 * FRAME,
  end: 9.5 * FRAME,
  duration: 0.8
};
export const PLAYER = {
  hp: PLAYER_BALANCE.maxHp,
  stamina: 140,
  poise: 21,
  regen: 45,
  regenDelay: 1
};
export const ROLLS = {
  light: {
    duration: 23 * FRAME,
    distance: 3.6,
    invincible: 11 * FRAME,
    dust: 7
  },
  medium: {
    duration: 32 * FRAME,
    distance: 3,
    invincible: 11 * FRAME,
    dust: 12
  },
  heavy: {
    duration: 47 * FRAME,
    distance: 2.2,
    invincible: 11 * FRAME,
    dust: 22
  }
};
import { WEAPONS } from './weapons.js';
export {
  WEAPONS,
  SHIELDS
} from './weapons.js';
export const ENEMIES = {
  ...KNIGHT_ENEMIES,
  blackKnight: {
    label: '黒騎士',
    hp: ENEMY_HP.blackKnight,
    ar: 510,
    poise: 76,
    souls: 800,
    weapon: 'greatsword',
    shield: true
  },
  hollow: {
    label: '亡者',
    hp: ENEMY_HP.hollow,
    ar: 108,
    poise: 0,
    souls: 20,
    weapon: 'sword',
    shield: false
  },
  soldier: {
    label: '亡者兵士',
    hp: ENEMY_HP.soldier,
    ar: 172,
    poise: 0,
    souls: 60,
    weapon: 'sword',
    shield: true
  },
  hollowCrossbow: {
    label: '亡者クロスボウ兵',
    hp: ENEMY_HP.hollowCrossbow,
    ar: 140,
    poise: 0,
    souls: 60,
    weapon: 'sword',
    shield: false,
    ranged: true
  },
  spear: {
    label: '亡者槍兵',
    hp: ENEMY_HP.spear,
    ar: 180,
    poise: 0,
    souls: 80,
    weapon: 'spear',
    shield: true
  },
  axe: {
    label: '亡者斧兵',
    hp: ENEMY_HP.axe,
    ar: 180,
    poise: 0,
    souls: 60,
    weapon: 'axe',
    shield: false
  },
  torch: {
    label: '松明亡者',
    hp: ENEMY_HP.torch,
    ar: 108,
    poise: 0,
    souls: 20,
    weapon: 'mace',
    shield: false,
    fire: true
  }
};

export function rollClass(load) {
  return load <= 25 ? 'light' : load <= 50 ? 'medium' : load <= 100 ? 'heavy' : null;
}

export function damage(attackPower, defensePower) {
  if (attackPower <= 0) {
    return 0;
  }
  if (defensePower <= 0) {
    return attackPower * 0.9;
  }
  const attackDefenseRatio = attackPower / defensePower;
  if (attackDefenseRatio <= 0.125) {
    return attackPower * 0.1;
  }
  if (attackDefenseRatio <= 1) {
    return attackPower * (19.2 / 49 * (attackDefenseRatio - 0.125) ** 2 + 0.1);
  }
  if (attackDefenseRatio <= 2.5) {
    return attackPower * (-0.4 / 3 * (attackDefenseRatio - 2.5) ** 2 + 0.7);
  }
  if (attackDefenseRatio <= 8) {
    return attackPower * (-0.8 / 121 * (attackDefenseRatio - 8) ** 2 + 0.9);
  }
  return attackPower * 0.9;
}
export {
  attackData
} from './basic-moves.js';
