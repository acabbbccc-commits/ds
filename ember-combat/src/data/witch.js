import { PLAYER_BALANCE } from './combat-balance.js';
export const BOSS_CONFIG = Object.freeze({
  name: '蝕みの魔女 セレーネ',
  hp: PLAYER_BALANCE.bossHp,
  souls: 12000,
  keepAway: 5.8,
  warpDistance: 10,
  projectileLimit: 240,
  effectLimit: 220
});
export const ERIS_CONFIG = Object.freeze({
  ...BOSS_CONFIG,
  name: '争いの女神 エリス',
  hp: PLAYER_BALANCE.bossHp
});
export const BOSS_PATTERNS = Object.freeze([
  {
    id: 'astral',
    name: '星屑の五連奏',
    color: 12223487,
    shape: 'star',
    windup: 1,
    duration: 3.8,
    ar: 330,
    parryable: false,
    description: '紫の星弾を5回、3方向へ連射'
  },
  {
    id: 'lotus',
    name: '紅蓮の九花',
    color: 16741166,
    shape: 'flame',
    windup: 1.15,
    duration: 4.1,
    ar: 370,
    parryable: false,
    description: '橙の花弁弾を3回、9方向へ放射'
  },
  {
    id: 'frost',
    name: '氷晶の機関砲',
    color: 6744831,
    shape: 'needle',
    windup: 1.1,
    duration: 4.2,
    ar: 300,
    parryable: false,
    description: '水色の氷槍を5回、7方向へ斉射'
  },
  {
    id: 'thunder',
    name: '雷獄の星座',
    color: 16770154,
    shape: 'lightning',
    windup: 1.1,
    duration: 4.6,
    ar: 440,
    parryable: false,
    description: '黄色い予告紋に時間差で雷柱が落下'
  },
  {
    id: 'eclipse',
    name: '黒月の三重輪',
    color: 9597439,
    shape: 'ring',
    windup: 1.2,
    duration: 4.5,
    ar: 350,
    parryable: false,
    description: '黒紫の環状弾幕が3回、全方向へ拡大'
  },
  {
    id: 'spiral',
    name: '翠嵐の二重螺旋',
    color: 6029248,
    shape: 'crystal',
    windup: 1,
    duration: 4.8,
    ar: 285,
    parryable: false,
    description: '翠の結晶弾を回転する2本の螺旋で連射'
  },
  {
    id: 'prism',
    name: '六門の虹光',
    color: 16755182,
    shape: 'prism',
    windup: 1.3,
    duration: 4.6,
    ar: 360,
    parryable: false,
    description: '六つの外周魔法門から虹色の光条を4連射'
  },
  {
    id: 'scythe',
    name: '月華の魔鎌',
    color: 16745931,
    shape: 'crescent',
    windup: 1.05,
    active: 0.32,
    recovery: 2.7,
    ar: 470,
    parryable: true,
    description: '接近 → 桃色の三日月で横薙ぎ。パリィ可能'
  },
  {
    id: 'lance',
    name: '金環の魔槍',
    color: 16763746,
    shape: 'lance',
    windup: 0.95,
    active: 0.24,
    recovery: 2.9,
    ar: 500,
    parryable: true,
    description: '接近 → 黄金のルーン槍で刺突。パリィ可能'
  },
  {
    id: 'hammer',
    name: '重星の魔槌',
    color: 14319359,
    shape: 'hammer',
    windup: 1.3,
    active: 0.3,
    recovery: 3.1,
    ar: 540,
    parryable: true,
    description: '接近 → 紫紅の重力槌を振り下ろす。パリィ可能'
  }
].map(pattern => Object.freeze(pattern)));
export const WITCH_LOADOUT = Object.freeze({ equipmentEnabled: false, meleeAR: 320, criticalAR: 400, hpMultiplier: 0.25, staminaMultiplier: 0.25 });
export const ASCENSION_PARRIES = 3;
export const WITCH_TIME_LIMIT = 90;

