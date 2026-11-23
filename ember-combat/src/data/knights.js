import { ENEMY_HP, REGION_HP } from './combat-balance.js';
import { legacyExecution } from './legacy-execution.js';
export const KNIGHT_SOURCES = {
  balder: {
    title: 'Dark Souls Wiki · Balder Knight',
    url: 'https://darksouls.wikidot.com/balder-knight'
  },
  heavy: {
    title: 'Dark Souls Wiki · Heavy Knight',
    url: 'https://darksouls.wikidot.com/heavy-knight'
  },
  silver: {
    title: 'Dark Souls Wiki · Silver Knight',
    url: 'https://darksouls.wikidot.com/silver-knight'
  }
};
const region = (id, label, hp, souls) => ({
  id,
  label,
  hp,
  souls
});
export const KNIGHT_ENEMIES = {
  balderSword: {
    label: 'バルデル騎士 / 貫通直剣',
    family: 'balder',
    equipment: 'バルデルの貫通直剣 + バルデルの盾',
    hp: ENEMY_HP.balderSword,
    ar: 280,
    poise: 36,
    souls: 160,
    weapon: 'sword',
    shield: true,
    scale: 1.12,
    regions: [
      region('parish', '城下不死教区', 129, 160),
      region('sens', 'センの古城', 380, 500)
    ],
    appearance: '細身の黒鉄鎧、顔の開いた兜、赤褐色の擦り切れたマント。細長い直剣と縦長の盾。',
    image: 'balder-knight-balder-side-sword.jpg'
  },
  balderRapier: {
    label: 'バルデル騎士 / レイピア',
    family: 'balder',
    equipment: 'レイピア + バックラー',
    hp: ENEMY_HP.balderRapier,
    ar: 250,
    poise: 36,
    souls: 200,
    weapon: 'sword',
    shield: true,
    scale: 1.12,
    regions: [
      region('parish', '城下不死教区', 151, 200),
      region('sens', 'センの古城', 380, 500)
    ],
    appearance: 'バルデル鎧に細い刺突剣と小円盾。剣先を上げる待ちの構えを区別。',
    image: 'balder-knight-rapier.jpg'
  },
  balderCrossbow: {
    label: 'バルデル騎士 / クロスボウ',
    family: 'balder',
    equipment: 'ライトクロスボウ',
    hp: ENEMY_HP.balderCrossbow,
    ar: 260,
    poise: 36,
    souls: 500,
    weapon: 'sword',
    shield: false,
    ranged: true,
    scale: 1.12,
    regions: [region('sens', 'センの古城', 134, 500)],
    appearance: '同じバルデル鎧で、盾を持たず木製の軽クロスボウを両腕で支持。',
    image: 'balder-knight-crossbow.jpg'
  },
  heavyMace: {
    label: 'ヘビーナイト / メイス',
    family: 'heavy',
    equipment: 'メイス + タワーシールド',
    hp: ENEMY_HP.heavyMace,
    ar: 300,
    poise: 100,
    souls: 800,
    weapon: 'mace',
    shield: true,
    scale: 1.5,
    regions: [
      region('parish', '城下不死教区', 372, 800),
      region('sens', 'センの古城', 620, 800)
    ],
    appearance: '幅広い鋼鉄の鎧、大きな丸い肩当て、閉じた兜。フランジ付きメイスと全身を覆う塔盾。',
    image: 'heavy-knight-sword.jpg',
    imageNote: '画像は大剣装備。鎧・盾を共通参照。メイス形状は装備ページも参照。'
  },
  heavyGreatsword: {
    label: 'ヘビーナイト / 大剣',
    family: 'heavy',
    equipment: '大剣 + タワーシールド',
    hp: ENEMY_HP.heavyGreatsword,
    ar: 340,
    poise: 100,
    souls: 1300,
    weapon: 'greatsword',
    shield: true,
    scale: 1.5,
    regions: [region('painted', 'エレーミアス絵画世界', 686, 1300)],
    appearance: '鋼鉄鎧とタワーシールドはメイス版と共通。幅広く長い両刃の大剣。',
    image: 'heavy-knight-sword.jpg'
  },
  silverSword: {
    label: 'シルバーナイト / 直剣',
    family: 'silver',
    equipment: 'シルバーナイトの直剣 + シルバーナイトの盾',
    hp: ENEMY_HP.silverSword,
    ar: 320,
    poise: 60,
    souls: 1000,
    weapon: 'sword',
    shield: true,
    scale: 1.22,
    regions: [region('anor', 'アノール・ロンド', 464, 1000)],
    appearance: '縦長の無表情な兜と上へ伸びる二本の角。銀色の山形胸甲、鎖帷子、装飾盾。',
    image: 'silver-knight-sword.jpg'
  },
  silverSpear: {
    label: 'シルバーナイト / 槍',
    family: 'silver',
    equipment: 'シルバーナイトの槍 + シルバーナイトの盾',
    hp: ENEMY_HP.silverSpear,
    ar: 350,
    poise: 60,
    souls: 1000,
    weapon: 'spear',
    shield: true,
    scale: 1.22,
    regions: [region('anor', 'アノール・ロンド', 464, 1000)],
    appearance: '銀騎士鎧に長い黒色の柄と翼状の穂先を持つ槍。装飾盾を併用。',
    image: 'silver-knight-spear.jpg'
  },
  silverGreatbow: {
    label: 'シルバーナイト / 大弓',
    family: 'silver',
    equipment: 'ドラゴン狩りの大弓 / 近接時は直剣と盾',
    hp: ENEMY_HP.silverGreatbow,
    ar: 380,
    poise: 60,
    souls: 1300,
    weapon: 'sword',
    shield: false,
    ranged: true,
    scale: 1.22,
    regions: [region('anor', 'アノール・ロンド', 464, 1300)],
    appearance: '銀騎士鎧に巨大な装飾弓と槍ほどの大矢。接近時に直剣と盾へ切替。',
    image: 'silver-knight-greatbow.jpg'
  }
};
for (const [id, spec] of Object.entries(KNIGHT_ENEMIES)) {
  for (const region of spec.regions) region.hp = REGION_HP[id][region.id];
  spec.legacyScale = spec.scale;
  spec.scale = 1;
}
const move = (label, ar, motion, windup, active, recovery, range, lunge, staminaDamage, note, extra = {}) => ({
  label,
  ar,
  motion,
  windup,
  active,
  recovery,
  range,
  lunge,
  staminaDamage,
  note,
  duration: windup + active + recovery,
  poise: 30,
  cost: 0,
  combo: 0,
  kind: 'knight',
  damageType: motion === 'thrust' ? 'thrust' : 'normal',
  powerSource: 'estimate',
  unparryable: false,
  unguardable: false,
  continuous: true,
  ...extra
});

function combo(label, ar, motion, count, gap, windup, active, recovery, range, lunge, staminaDamage, note, extra = {}) {
  const sequence = [];
  for (let i = 0; i < count; i++) {
    const previous = sequence[i - 1];
    const start = previous ? Math.max(i * gap, previous.start + previous.windup + previous.active + previous.recovery) : 0;
    sequence.push({
      start,
      windup: i ? gap * 0.55 : windup,
      active,
      recovery: i === count - 1 ? recovery : 0.12,
      motion,
      combo: i % 2,
      lunge
    });
  }
  const last = sequence.at(-1);
  return move(label, ar, motion, windup, active, recovery, range, lunge, staminaDamage, note, {
    sequence,
    duration: last.start + last.windup + last.active + last.recovery,
    ...extra
  });
}
const balderSword = {
  thrust: move('突き / 単発', KNIGHT_ENEMIES.balderSword.ar, 'thrust', 0.54, 0.18, 0.56, 2.05, 0.36, 62, '上体を前に乗せ、細い剣をまっすぐ伸ばす。'),
  doubleThrust: combo('突きコンボ / 2回', KNIGHT_ENEMIES.balderSword.ar, 'thrust', 2, 0.68, 0.54, 0.18, 0.64, 2.05, 0.3, 62, '同じ直線上へ二段。各段に独立した接触判定。'),
  heavySlash: move('両手持ちの大振り斬り', 320, 'slash', 1, 0.28, 0.86, 2.25, 0.35, 90, '盾を腕の外へ下げ、左手を柄に添えて大きく振りかぶる。', {
    twoHanded: true,
    poise: 45
  }),
  doubleSlash: combo('連続斬り / 2回', 250, 'slash', 2, 0.62, 0.5, 0.23, 0.64, 2, 0.24, 48, '横斬りを左右へ交互に二回。'),
  tripleSlash: combo('連続斬り / 3回', 250, 'slash', 3, 0.62, 0.5, 0.23, 0.78, 2, 0.24, 48, '腰の回転から三段。最後の振り終わりに隙。'),
  bash: move('盾バッシュ', 70, 'shieldBash', 0.48, 0.2, 0.65, 1.05, 0.28, 155, '盾面を前へ押し出す。低威力・高スタミナ削り。', {
    damageType: 'strike',
    poise: 45
  })
};
const balderRapier = {
  quickThrust: move('高速突き / 単発', KNIGHT_ENEMIES.balderRapier.ar, 'thrust', 0.26, 0.13, 0.38, 1.98, 0.28, 45, '細いレイピアを短い予備動作から突き出す。'),
  doubleThrust: combo('高速突き / 2回', KNIGHT_ENEMIES.balderRapier.ar, 'thrust', 2, 0.42, 0.26, 0.13, 0.5, 1.98, 0.24, 45, '肘を引き、短い間隔で二段突き。'),
  parryStance: move('パリィ構え', 0, 'parryStance', 0.32, 1.7, 0.4, 0, 0, 0, '剣先を高くし、小円盾を前に置く。正面の近接攻撃を待ち、弾いた時だけリポスト。', {
    parryStance: true,
    parryOpen: 0.32,
    parryClose: 2.02,
    unparryable: true
  }),
  riposte: move('反撃リポスト', 390, 'thrust', 0.42, 0.16, 0.9, 1.95, 0.42, 100, 'パリィ成功後のみ発動する高威力の刺突。', {
    counterOnly: true,
    unparryable: true,
    unguardable: true,
    poise: 100
  })
};

function heavyMoves(great = false) {
  const add = great ? 45 : 0;
  const r = great ? 2.8 : 2.2;
  const w = great ? 0.16 : 0;
  return {
    swing: move('横振り / 単発', 300 + add, 'slash', 0.92 + w, 0.3, 0.88, r, 0.33, 110, '重い武器を腰のひねりで横へ振る。'),
    doubleSwing: combo('横振り / 2回', 300 + add, 'slash', 2, 1.04 + w, 0.92 + w, 0.3, 1, r, 0.27, 110, '大きな弧を二回。振り終わりに重い立て直し。'),
    slam: move(great ? '大剣の縦振り' : 'メイス叩きつけ', 404 + add, 'overhead', 1.32 + w, 0.3, 1.12, r, 0.35, 145, '頭上まで振りかぶり、膝と腰を沈めて真下へ叩く。', {
      powerSource: great ? 'estimate' : 'user-guide',
      poise: 85,
      knockback: 0.55
    }),
    bash: move('タワーシールドバッシュ', 378 + add, 'shieldBash', 0.78 + w, 0.24, 0.96, 1.35, 0.42, 200, '大きな塔盾を体ごと押し出す。強いガード削り。', {
      powerSource: great ? 'estimate' : 'user-guide',
      damageType: 'strike',
      poise: 90,
      knockback: 0.65
    }),
    charge: move('踏み込みチャージ', 350 + add, great ? 'overhead' : 'slash', 1.14 + w, 0.28, 1.05, r, 0.65, 130, 'いったん溜め、重い足取りで前方へ踏み込む。', {
      approach: 1.6,
      poise: 75
    })
  };
}
const silverSword = {
  thrust: move('直線突き', 320, 'thrust', 0.62, 0.2, 0.8, 2.25, 0.4, 85, '上体を前に乗せて突き、剣をゆっくり引く。'),
  rightSlash: move('右振り / 横斬り', 330, 'slash', 0.68, 0.27, 0.9, 2.22, 0.3, 80, '盾側から右腕側へ横一閃。追撃せず長い後隙。', { combo: 0 }),
  runningSlash: move('ランニングスラッシュ', 370, 'overhead', 1.04, 0.26, 0.94, 2.28, 0.5, 95, '走り込み、剣を背後へ上げて縦に振り下ろす。', {
    approach: 2.4,
    poise: 55
  }),
  tripleSlash: combo('3連コンボ', 360, 'slash', 3, 0.58, 0.44, 0.22, 0.94, 2.18, 0.24, 58, '比較的速い三段斬り。最終段を512に設定。', {
    powerSource: 'user-guide',
    powers: [360, 420, 512]
  }),
  bash: move('盾バッシュ', 272, 'shieldBash', 0.5, 0.2, 0.68, 1.12, 0.28, 165, '盾を前へ打ち出す。', {
    powerSource: 'user-guide',
    damageType: 'strike',
    poise: 55
  }),
  bashThrust: combo('盾バッシュ → 短い突き', 272, 'shieldBash', 2, 0.74, 0.5, 0.2, 0.72, 1.18, 0.25, 150, '盾打ちの後に短い刺突。', {
    sequence: [
      {
        start: 0,
        windup: 0.5,
        active: 0.2,
        recovery: 0.18,
        motion: 'shieldBash',
        range: 1.12,
        lunge: 0.25,
        ar: 272,
        powerSource: 'user-guide'
      },
      {
        start: 0.88,
        windup: 0.32,
        active: 0.18,
        recovery: 0.72,
        motion: 'thrust',
        range: 2.08,
        lunge: 0.28,
        ar: 260,
        staminaDamage: 65,
        powerSource: 'estimate'
      }
    ],
    duration: 2.1,
    powers: [272, 260],
    powerSource: 'mixed'
  }),
  shieldPierce: move('スローウィンドアップ突き / 盾貫通', 390, 'thrust', 1.42, 0.22, 0.98, 2.5, 0.52, 100, '盾を剣の上へ持ち上げてから突く。正面ガードを貫通。', {
    shieldLift: true,
    unguardable: true,
    approach: 0.32
  })
};
const silverSpear = {
  lunge: move('突進突き', 400, 'thrust', 0.94, 0.24, 0.9, 3.55, 0.65, 100, '長い槍を構え、大きく前へ踏み込む。', {
    approach: 1.75,
    poise: 50
  }),
  triplePoke: combo('3連突き', 440, 'thrust', 3, 0.64, 0.52, 0.18, 0.92, 3.5, 0.22, 85, '向きを固定し、同じ線へ三段突き。追尾は予備動作の初期だけ。', { powerSource: 'user-guide' }),
  spin: move('回転斬り', 350, 'slash', 0.76, 0.35, 0.82, 3.2, 0.2, 95, '長柄を大きく横へ払い、腰を回す。', { spin: true }),
  spinThrust: move('回転斬り → 突き', 350, 'slash', 0.76, 0.35, 0.82, 3.2, 0.2, 95, '横払いの後に正面の突きを追加。', {
    sequence: [
      {
        start: 0,
        windup: 0.76,
        active: 0.35,
        recovery: 0.2,
        motion: 'slash',
        lunge: 0.2,
        spin: true
      },
      {
        start: 1.31,
        windup: 0.35,
        active: 0.2,
        recovery: 0.9,
        motion: 'thrust',
        lunge: 0.35,
        ar: 380
      }
    ],
    duration: 2.76,
    powers: [350, 380]
  }),
  slowSpin: move('溜め回転斬り', 390, 'slash', 1.28, 0.37, 1.02, 3.3, 0.25, 110, 'より長く溜める横払い。追撃を付けない。', { spin: true }),
  shieldPierce: move('盾上からの特殊突き / 盾貫通', 420, 'thrust', 1.5, 0.22, 1, 3.6, 0.5, 110, '槍と盾を上げてから直線へ伸ばす。ガードを貫通。', {
    shieldLift: true,
    unguardable: true
  }),
  bash: move('盾バッシュ', 272, 'shieldBash', 0.5, 0.2, 0.72, 1.12, 0.28, 165, '直剣版と同じ盾打ち。槍は体の外へ避ける。', {
    powerSource: 'user-guide',
    damageType: 'strike',
    poise: 55
  })
};
export const KNIGHT_ATTACKS = {
  balderSword,
  balderRapier,
  balderCrossbow: {
    shot: move('ボルト射撃', KNIGHT_ENEMIES.balderCrossbow.ar, 'crossbow', 0.88, 0.1, 1.05, 18, 0, 70, '両腕で照準を定めてボルトを射出し、装填に戻る。', {
      projectile: 'bolt',
      projectileSpeed: 13,
      unparryable: true
    }),
    switchMelee: move('近接武器へ持ち替え', 0, 'switch', 0.4, 0, 0.48, 0, 0, 0, '接近時の持ち替えは今回の補完実装。資料には射手として記載。', {
      switchToMelee: true,
      unparryable: true
    }),
    ...balderSword
  },
  heavyMace: heavyMoves(),
  heavyGreatsword: heavyMoves(true),
  silverSword,
  silverSpear,
  silverGreatbow: {
    greatShot: move('ドラゴン狩りの大矢射撃', 380, 'greatbow', 1.5, 0.1, 1.2, 22, 0, 155, '大弓を引き絞り、槍ほどの矢を放つ。ガードしても後退。', {
      powerSource: 'user-guide',
      projectile: 'greatArrow',
      projectileSpeed: 11,
      knockback: 1.15,
      guardKnockback: 0.8,
      unparryable: true,
      poise: 80
    }),
    switchMelee: move('直剣と盾へ持ち替え', 0, 'switch', 0.42, 0, 0.48, 0, 0, 0, '近接距離で大弓をしまい、直剣と盾で戦闘へ移る。', {
      switchToMelee: true,
      unparryable: true
    }),
    ...silverSword
  }
};

export function knightAttack(type, id) {
  const source = KNIGHT_ATTACKS[type]?.[id];
  if (!source) {
    throw new RangeError(`Unknown knight attack: ${ type }/${ id }`);
  }
  return legacyExecution(source, type, id, KNIGHT_ENEMIES[type].legacyScale);
}
export const knightRegion = (type, id) => KNIGHT_ENEMIES[type]?.regions.find(r => r.id === id) || KNIGHT_ENEMIES[type]?.regions[0];
