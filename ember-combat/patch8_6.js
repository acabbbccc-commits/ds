import { PATCH8_EFFECTS } from './patch8.js';
import { installPatch8_4 } from './patch8_4.js';
import { areaVisuals } from './src/render/patch8-aoe-effects.js';

const POISON_BUILD = 'poisonBuild';
export const PATCH8_POISON_DROP_TEST = { group: POISON_BUILD, label: '毒ビルドのパーツだけをドロップ' };

function poisonPart(name, cost, trigger, description, apply) {
  return { name, cost, trigger, description, apply, dropGroup: POISON_BUILD };
}

export const PATCH8_6_EFFECTS = Object.freeze({
  venom_extract: poisonPart('深緑の滴', 1, 'hit',
    '命中でコンボ毒1と毒印1を付ける。すでに毒印がある敵にはコンボ毒2。',
    (combat, { target, patch8 }, count) => {
      const stacks = combat.markCount(target, 'venom') ? 2 : 1;
      combat.mark(target, 'venom', count);
      combat.applyPoison(target, stacks * count * patch8.poisonMultiplier, 'venom_extract', { visual: false });
      combat.poisonCue('venom_extract', target);
    }),
  venom_needles: poisonPart('三連の痺れ針', 2, 'hit',
    '武器攻撃力18%で3回追撃し、有効命中1回につきコンボ毒1を付ける。',
    (combat, session, count) => {
      const { player, target, patch8 } = session;
      for (let needle = 0; needle < count * 3; needle++) {
        if (!combat.extraAttack(session, target, 1, 0.18, 'venom_needles')) continue;
        combat.applyPoison(target, patch8.poisonMultiplier, 'venom_needles', { visual: false });
        combat.poisonCue('venom_needles', target, { from: player, index: needle });
      }
    }),
  venom_ricochet: poisonPart('跳ね胞子', 1, 'hit',
    '主対象にコンボ毒1を付け、胞子を2回まで跳ねさせる。3m以内の最も近い未命中の敵へ毎回コンボ毒1。',
    (combat, { target, patch8 }, count) => {
      const visited = new Set([target]);
      const stacks = count * patch8.poisonMultiplier;
      combat.applyPoison(target, stacks, 'venom_ricochet');
      let source = target;
      for (let jump = 0; jump < 2; jump++) {
        const next = combat.nearby(source, 3).find(enemy => !visited.has(enemy) && Math.abs(enemy.y - source.y) <= 1);
        if (!next) break;
        combat.applyPoison(next, stacks, 'venom_ricochet', { visual: { from: source, index: jump + 1 } });
        visited.add(next);
        source = next;
      }
    }),
  venom_mist: poisonPart('緑燐の霧', 2, 'after',
    '主対象の足元に半径2.8mの霧を4秒設置。毎秒、範囲内の敵にコンボ毒1。破印のある敵にはコンボ毒2。',
    (combat, session, count) => combat.placeFields(session, count, {
      id: 'venom_mist', layout: 'center', radius: 2.8, lifetime: 4, interval: 1, color: 0x95cf63,
      decorate: areaVisuals.venom_mist,
      pulse(combat, { patch8 }, _field, targets) {
        for (const enemy of targets) {
          const stacks = combat.markCount(enemy, 'execution') ? 2 : 1;
          combat.applyPoison(enemy, stacks * patch8.poisonMultiplier, 'venom_mist');
        }
      }
    })),
  venom_coating: poisonPart('蝕みの塗油', 1, 'after',
    '攻撃後8秒間、次の直接攻撃の有効命中3回にコンボ毒1を追加する。致命命中ならコンボ毒2。',
    (combat, { player, patch8 }, count) => {
      combat.armEffect('venom_coating', ['hit'], 3 * count, 8, (combat, target, { critical, combo, comboFinisher }) => {
        const stacks = critical && (!combo || comboFinisher) ? 2 : 1;
        combat.applyPoison(target, stacks * patch8.poisonMultiplier, 'venom_coating', { visual: { from: player } });
      });
      combat.poisonCue('venom_coating', player, { phase: 'cast' });
    }),
  venom_evasion: poisonPart('残り香の歩法', 1, 'after',
    '攻撃後8秒以内の次の回避で、出発地点から2.3m以内の敵にコンボ毒2を付ける。魔女のワープでも発動する。',
    (combat, { player, patch8 }, count) => {
      combat.armEffect('venom_evasion', ['roll', 'witchWarp'], count, 8, (combat, actor, { from }) => {
        const origin = from ?? actor;
        combat.poisonCue('venom_evasion', origin, { phase: 'evade' });
        for (const enemy of combat.nearby(origin, 2.3)) {
          if (Math.abs(enemy.y - origin.y) <= 1) combat.applyPoison(enemy, 2 * patch8.poisonMultiplier, 'venom_evasion');
        }
      });
      combat.poisonCue('venom_evasion', player, { phase: 'cast' });
    }),
  venom_refine: poisonPart('熟毒の醸成', 2, 'hit',
    '敵が持つコンボ毒と同じ数の通常のコンボ毒を追加する。付与上限まで。',
    (combat, { target }, count) => {
      let added = false;
      for (let activation = 0; activation < count; activation++) {
        if (!combat.applyPoison(target, combat.poisonCount(target), 'venom_refine')) break;
        added = true;
      }
      return added;
    }),
  venom_seal: poisonPart('重ね毒の秘印', 1, 'after',
    '攻撃後6秒間、コンボ毒を付けるたびに追加で1スタック付与する。',
    (combat, { player }, count) => {
      combat.addPoisonBonus(6 * count);
      combat.poisonCue('venom_seal', player);
    }),
  venom_fracture: poisonPart('瘴気の裂札', 1, 'hit',
    '破印1とコンボ毒1を付ける。10秒間、その敵へのコンボ毒の付与上限が12から18になる。',
    (combat, { target, patch8 }, count) => {
      combat.mark(target, 'execution', count);
      combat.raisePoisonLimit(target, 18, 10);
      combat.applyPoison(target, count * patch8.poisonMultiplier, 'venom_fracture', { visual: false });
      combat.poisonCue('venom_fracture', target);
    }),
  venom_haste: poisonPart('早蝕の刻み', 1, 'hit',
    '敵が持つコンボ毒のダメージ間隔を0.2秒から0.1秒に短縮する。残りのダメージ回数はそのまま。',
    (combat, { target }) => {
      if (!combat.speedUpPoison(target, 0.1)) return false;
      combat.poisonCue('venom_haste', target);
    }),
  venom_spike: poisonPart('蝕霜の杭', 2, 'hit',
    '1回に2ダメージを与える濃縮毒を付ける。弱攻撃で1、強攻撃で3スタック。0.2秒間隔で8秒続く。',
    (combat, { target, patch8, attacks, strike }, count) => {
      const stacks = attacks[strike - 1] === 'heavy' ? 3 : 1;
      return combat.applyPoison(target, stacks * count * patch8.poisonMultiplier, 'venom_spike', { damage: 2, ticks: 40 });
    }),
  venom_preserve: poisonPart('腐らずの封', 1, 'hit',
    '敵が持つコンボ毒を各25回分延長する。1スタックにつき1回まで。',
    (combat, { target }) => {
      if (!combat.extendPoison(target, 25)) return false;
      combat.poisonCue('venom_preserve', target);
    }),
  venom_rupture: poisonPart('毒脈破裂', 2, 'hit',
    '古いコンボ毒を最大4スタック消費し、各スタックの残りダメージを最大18回分ずつ即座に与える。',
    (combat, { target }, count) => {
      if (!combat.advancePoisonDamage(target, 4 * count, 18, 'venom_rupture', true)) return false;
      combat.poisonCue('venom_rupture', target);
    }),
  venom_shell: poisonPart('毒殻の護り', 1, 'hit',
    'コンボ毒のある敵への命中で、1スタックにつきHPを1回復（最大6）。次の直接被ダメージを25%軽減。軽減はコンボ終了から8秒で失効。',
    (combat, session, count) => {
      const { player, target } = session;
      const stacks = combat.poisonCount(target);
      if (!stacks) return false;
      player.hp = Math.min(player.maxHp, player.hp + Math.min(6, stacks) * count);
      combat.addGuard(session, count, 0.25, 8, 'venom_shell');
      combat.poisonCue('venom_shell', player);
    }),
  venom_omen: {
    ...poisonPart('先触れの花粉', 1, 'hit',
      'いずれかのコンボセットに装備すると、各ウェーブの開始時に出現した敵全体へコンボ毒1を付ける。自段の命中では毒印1を付ける。',
      (combat, { target }, count) => {
        combat.mark(target, 'venom', count);
        combat.poisonCue('venom_omen', target);
      }),
    onWaveStart(combat, enemies) {
      for (const enemy of enemies) combat.applyPoison(enemy, 1, 'venom_omen');
    }
  },
  venom_scatter: poisonPart('散毒の小瓶', 1, 'after',
    '攻撃後、ランダムな敵にコンボ毒1を3回付ける。同じ敵にも続けて当たる。',
    (combat, { player, patch8 }, count) => {
      const enemies = combat.livingEnemies();
      if (!enemies.length) return false;
      for (let shot = 0; shot < 3 * count; shot++) {
        const target = combat.randomEnemy(enemies);
        combat.applyPoison(target, patch8.poisonMultiplier, 'venom_scatter', { visual: false });
        combat.poisonCue('venom_scatter', target, { from: player, index: shot });
      }
    }),
  venom_weakening_cloud: {
    ...poisonPart('力奪いの瘴気', 2, 'after',
      '敵全体にコンボ毒2。8秒間、敵の攻撃力を25%下げる。戦闘中1回。',
      (combat, { patch8 }) => {
        const enemies = combat.livingEnemies();
        if (!enemies.length) return false;
        for (const enemy of enemies) {
          combat.applyPoison(enemy, 2 * patch8.poisonMultiplier, 'venom_weakening_cloud', { visual: false });
          combat.weaken(enemy, 8);
          combat.poisonCue('venom_weakening_cloud', enemy);
        }
      }),
    exhaust: true
  },
  venom_death_seed: poisonPart('葬毒の火種', 2, 'hit',
    '命中した敵にコンボ毒2と火種を仕込む。その敵が倒れると、残る敵全体に倒れた敵の最大HP分の毒ダメージを与える。',
    (combat, { target, patch8 }, count) => {
      combat.applyPoison(target, 2 * count * patch8.poisonMultiplier, 'venom_death_seed', { visual: false });
      combat.armDeathDetonation(target, 'venom_death_seed');
      combat.poisonCue('venom_death_seed', target);
    }),
  venom_aura: poisonPart('絶えぬ瘴息', 2, 'after',
    '攻撃後から戦闘終了まで、3秒ごとに敵全体へコンボ毒1。再発動しても重複しない。',
    (combat, { player, patch8 }, count) => {
      const armed = combat.addBattlePulse('venom_aura', 3, enemies => {
        if (enemies.length) combat.poisonCue('venom_aura', player, { phase: 'pulse' });
        for (const enemy of enemies) combat.applyPoison(enemy, count * patch8.poisonMultiplier, 'venom_aura');
      });
      if (armed === false) return false;
      combat.poisonCue('venom_aura', player, { phase: 'cast' });
    }),
  venom_enduring_blade: poisonPart('蝕刃の誓約', 2, 'after',
    '攻撃後から戦闘終了まで、自分の攻撃がガードされずにダメージを与えるたび、対象へコンボ毒1。再発動しても重複しない。',
    (combat, { player, patch8 }, count) => {
      const armed = combat.armEffect('venom_enduring_blade', ['hit'], Infinity, Infinity,
        (combat, target) => combat.applyPoison(target, count * patch8.poisonMultiplier, 'venom_enduring_blade', { visual: { from: player } }), true);
      if (armed === false) return false;
      combat.poisonCue('venom_enduring_blade', player, { phase: 'cast' });
    }),
  venom_triplicate: {
    ...poisonPart('三重の毒紋', 2, 'hit',
      '対象が持つコンボ毒を付与上限まで3倍にする。増えた毒は威力と残り時間を引き継ぐ。戦闘中1回。',
      (combat, { target }) => {
        combat.copyPoison(target, 2, 'venom_triplicate');
        combat.poisonCue('venom_triplicate', target);
      }),
    exhaust: true
  },
  venom_second_strike: poisonPart('毒狩りの一閃', 1, 'hit',
    '命中した敵にコンボ毒が付いていれば、武器攻撃力50%でもう一度攻撃する。',
    (combat, session, count) => {
      const { player, target } = session;
      if (!combat.poisonCount(target) || !combat.extraAttack(session, target, count, 0.5, 'venom_second_strike')) return false;
      combat.poisonCue('venom_second_strike', target, { from: player });
    })
});

export function installPatch8_6(context, options = {}) {
  return installPatch8_4(context, {
    ...options,
    effects: { ...(options.effects ?? PATCH8_EFFECTS), ...PATCH8_6_EFFECTS },
    dropGroups: { ...options.dropGroups, [POISON_BUILD]: '毒ビルド' }
  });
}
