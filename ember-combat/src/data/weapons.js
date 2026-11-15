import { WEAPON_AR } from './combat-balance.js';
export const WEAPONS = {
  sword: {
    label: 'ロングソード',
    en: 'LONGSWORD',
    criticalMotion: 'straightSword',
    criticalSpacing: 1.05,
    ar: WEAPON_AR.sword,
    poise: 20,
    cost: 20,
    range: 2.05,
    windup: 0.24,
    active: 0.17,
    recovery: 0.38,
    motion: 'slash',
    critical: 100
  },
  axe: {
    label: 'バトルアクス',
    en: 'BATTLE AXE',
    criticalMotion: 'axe',
    criticalSpacing: 1.05,
    ar: WEAPON_AR.axe,
    poise: 35,
    cost: 26,
    range: 1.85,
    windup: 0.34,
    active: 0.16,
    recovery: 0.5,
    motion: 'overhead',
    critical: 100
  },
  curved: {
    label: 'シミター',
    en: 'SCIMITAR',
    criticalMotion: 'curvedSword',
    criticalSpacing: 1.05,
    ar: WEAPON_AR.curved,
    poise: 20,
    cost: 17,
    range: 1.9,
    windup: 0.18,
    active: 0.15,
    recovery: 0.31,
    motion: 'slash',
    critical: 100,
    bleed: 22
  },
  mace: {
    label: 'メイス',
    en: 'MACE',
    criticalMotion: 'hammer',
    criticalSpacing: 1.05,
    ar: WEAPON_AR.mace,
    poise: 35,
    cost: 25,
    range: 1.75,
    windup: 0.32,
    active: 0.15,
    recovery: 0.52,
    motion: 'overhead',
    critical: 100
  },
  dagger: {
    label: 'ダガー',
    en: 'DAGGER',
    criticalMotion: 'dagger',
    criticalSpacing: 0.7,
    ar: WEAPON_AR.dagger,
    poise: 5,
    cost: 12,
    range: 1.45,
    windup: 0.13,
    active: 0.12,
    recovery: 0.26,
    motion: 'thrust',
    critical: 147
  },
  spear: {
    label: 'スピア',
    en: 'SPEAR',
    criticalMotion: 'spear',
    criticalSpacing: 1.65,
    ar: WEAPON_AR.spear,
    poise: 20,
    cost: 22,
    range: 3.05,
    windup: 0.28,
    active: 0.18,
    recovery: 0.41,
    motion: 'thrust',
    critical: 100
  },
  greatsword: {
    label: 'ツヴァイヘンダー',
    en: 'ZWEIHANDER',
    criticalMotion: 'colossalSword',
    criticalSpacing: 1.65,
    ar: WEAPON_AR.greatsword,
    poise: 50,
    cost: 35,
    range: 2.8,
    windup: 0.46,
    active: 0.24,
    recovery: 0.65,
    motion: 'slash',
    critical: 100
  }
};
export const SHIELDS = {
  kite: {
    label: 'カイトシールド',
    cut: 1,
    stability: 56
  },
  cracked: {
    label: 'ヒビ割れた円盾',
    cut: 0.65,
    stability: 40
  },
  tower: {
    label: '塔の大盾',
    cut: 1,
    stability: 82,
    noParry: true
  }
};
const sharedWeapons = {
  blackKnightSword: ['黒騎士の剣', 'BLACK KNIGHT SWORD', 'greatsword', 'blackKnight', 2.18],
  balderSideSword: ['バルデルの貫通直剣', 'BALDER SIDE SWORD', 'sword', 'balderSword', 1.43],
  rapier: ['レイピア', 'RAPIER', 'dagger', 'balderRapier', 1.41],
  heavyKnightMace: ['ヘビーナイトのメイス', 'HEAVY KNIGHT MACE', 'mace', 'heavyMace', 1.35],
  heavyKnightGreatsword: ['ヘビーナイトの大剣', 'HEAVY KNIGHT GREATSWORD', 'greatsword', 'heavyGreatsword', 1.9],
  silverKnightSword: ['シルバーナイトの直剣', 'SILVER KNIGHT SWORD', 'sword', 'silverSword', 1.51],
  silverKnightSpear: ['シルバーナイトの槍', 'SILVER KNIGHT SPEAR', 'spear', 'silverSpear', 2.77]
};
export const LEGACY_WEAPON_IDS = Object.freeze(Object.keys(WEAPONS));
export const BASIC_KINDS = Object.freeze(['light', 'heavy', 'running', 'jump', 'retreat']);
export const basicMoveId = (weapon, kind, twoHand = false, combo = 0) => `${ weapon }.${ twoHand ? 'two' : 'one' }.${ kind }.${ combo }`;
for (const [id, w] of Object.entries(WEAPONS)) {
  Object.assign(w, {
    id,
    category: id,
    modelId: id,
    poseProfile: 'basic',
    classification: 'melee',
    grip: {
      main: [0, 0, 0],
      offhand: [0, 0, 0.09]
    },
    hands: ['one', 'two'],
    moveIds: [
      ...BASIC_KINDS.flatMap(kind => [false, true].flatMap(two => [0, 1].map(combo => basicMoveId(id, kind, two, combo)))),
      ...id === 'spear' ? [0, 1].map(combo => basicMoveId(id, 'shieldPoke', false, combo)) : []
    ],
    requiredMoves: {
      one: basicMoveId(id, 'light'),
      two: basicMoveId(id, 'light', true)
    },
    inputMapping: 'legacy'
  });
}
export const ENEMY_LOADOUTS = {
  hollowCrossbow: {
    weapon: 'sword',
    shield: 'kite',
    armor: 'knight',
    rangedModel: 'crossbow'
  },
  blackKnight: {
    weapon: 'blackKnightSword',
    shield: 'blackKnightShield',
    armor: 'blackKnight'
  },
  balderSword: {
    weapon: 'balderSideSword',
    shield: 'balderShield',
    armor: 'balder'
  },
  balderRapier: {
    weapon: 'rapier',
    shield: 'buckler',
    armor: 'balder'
  },
  balderCrossbow: {
    weapon: 'balderSideSword',
    shield: 'balderShield',
    armor: 'balder',
    rangedModel: 'crossbow'
  },
  heavyMace: {
    weapon: 'heavyKnightMace',
    shield: 'heavyTower',
    armor: 'heavyKnight'
  },
  heavyGreatsword: {
    weapon: 'heavyKnightGreatsword',
    shield: 'heavyTower',
    armor: 'heavyKnight'
  },
  silverSword: {
    weapon: 'silverKnightSword',
    shield: 'silverKnightShield',
    armor: 'silverKnight'
  },
  silverSpear: {
    weapon: 'silverKnightSpear',
    shield: 'silverKnightShield',
    armor: 'silverKnight'
  },
  silverGreatbow: {
    weapon: 'silverKnightSword',
    shield: 'silverKnightShield',
    armor: 'silverKnight',
    rangedModel: 'greatbow'
  }
};
export const SHARED_MOVE_NAMES = {
  blackKnight: ['combo', 'pound', 'golf', 'stab', 'charged', 'running'],
  balderSword: ['thrust', 'doubleThrust', 'heavySlash', 'doubleSlash', 'tripleSlash'],
  balderRapier: ['quickThrust', 'doubleThrust'],
  heavyMace: ['swing', 'doubleSwing', 'slam', 'charge'],
  heavyGreatsword: ['swing', 'doubleSwing', 'slam', 'charge'],
  silverSword: ['thrust', 'rightSlash', 'runningSlash', 'tripleSlash'],
  silverSpear: ['lunge', 'triplePoke', 'spin', 'spinThrust', 'slowSpin']
};
export const ATTACK_HOLD_SECONDS = 0.35;
const playerInputs = {
  blackKnight: {
    light: 'combo',
    lightHold: 'pound',
    heavy: 'golf',
    heavyHold: 'stab'
  },
  balderSword: {
    light: 'thrust',
    lightHold: 'doubleThrust',
    twoLight: 'heavySlash',
    heavy: 'doubleSlash',
    heavyHold: 'tripleSlash'
  },
  balderRapier: {
    light: 'quickThrust',
    heavy: 'doubleThrust'
  },
  heavyMace: {
    light: 'swing',
    lightHold: 'doubleSwing',
    heavy: 'slam',
    heavyHold: 'charge'
  },
  heavyGreatsword: {
    light: 'swing',
    lightHold: 'doubleSwing',
    heavy: 'slam',
    heavyHold: 'charge'
  },
  silverSword: {
    light: 'thrust',
    lightHold: 'rightSlash',
    heavy: 'runningSlash',
    heavyHold: 'tripleSlash'
  },
  silverSpear: {
    light: 'lunge',
    lightHold: 'triplePoke',
    heavy: 'spin',
    heavyHold: 'spinThrust'
  }
};
for (const [id, [label, en, category, modelId, length]] of Object.entries(sharedWeapons)) {
  const base = WEAPONS[category];
  const moveIds = SHARED_MOVE_NAMES[modelId].map(name => `${ modelId }.${ name }`);
  WEAPONS[id] = {
    ...base,
    id,
    label,
    en,
    category,
    modelId,
    length,
    poseProfile: modelId,
    moveIds,
    requiredMoves: {
      one: moveIds[0],
      two: moveIds[0]
    },
    inputMapping: Object.fromEntries(Object.entries(playerInputs[modelId]).map(([key, name]) => [
      key,
      `${ modelId }.${ name }`
    ])),
    balanceStatus: 'provisional',
    hands: ['one', 'two'],
    ar: WEAPON_AR[id],
    cost: base.cost,
    ...({
      blackKnightSword: { criticalMotion: 'greatsword', criticalSpacing: 1.8 },
      rapier: { criticalMotion: 'thrustingSword', criticalSpacing: 1.25 },
      heavyKnightMace: { criticalSpacing: 1.5 },
      heavyKnightGreatsword: { criticalSpacing: 1.75 },
      silverKnightSpear: { criticalSpacing: 2.65 }
    }[id] || {})
  };
}
const sharedShields = {
  blackKnightShield: ['黒騎士の盾', 'blackKnight', 56, false],
  balderShield: ['バルデルの盾', 'balder', 56, false],
  buckler: ['バックラー', 'buckler', 56, false],
  heavyTower: ['ヘビーナイトのタワーシールド', 'heavy', 82, true],
  silverKnightShield: ['シルバーナイトの盾', 'silver', 56, false]
};
for (const [id, [label, modelId, stability, noParry]] of Object.entries(sharedShields)) {
  SHIELDS[id] = {
    label,
    modelId,
    cut: 1,
    stability,
    noParry,
    balanceStatus: 'provisional'
  };
}
for (const [id, s] of Object.entries(SHIELDS)) {
  Object.assign(s, {
    id,
    modelId: s.modelId || id,
    canParry: !s.noParry,
    mount: {
      hand: [0.08, 0.1, 0.14],
      back: [0, 0, 0]
    },
    classification: 'defense'
  });
}
