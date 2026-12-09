import { PATCH8_EFFECTS } from './patch8.js';
import { installPatch8_1 } from './patch8_1.js';
import { facing, forward } from './src/core/math.js';
import { REFERENCE_ATTACK_SCALE } from './src/data/combat-balance.js';
import { previousAttack } from './src/data/patch8-attack-parts.js';
import { BOSS_PATTERNS } from './src/data/witch.js';

const WITCH_PATTERNS_BY_ID = Object.fromEntries(BOSS_PATTERNS.map(pattern => [pattern.id, pattern]));
const MAGIC_COMBO_DROP_GROUP = 'magicCombo';
const MARK_GROUPS_IN_PRIORITY_ORDER = ['blaze', 'venom', 'execution', 'rhythm'];

function emitSpellCast(combat, session, pattern, effectId) {
  combat.emit('bossAttack', session.player, { pattern: pattern.id, patch8Effect: effectId });
}

function showSpellImpact(fx, pattern, player, target, successfulHits) {
  if (!fx) return;
  const { x, y, z } = target;
  if (pattern.id === 'thunder') {
    fx.lightning(x, z, pattern.color);
    return;
  }
  const height = y + 1;
  const angle = facing(player, target);
  if (pattern.parryable) {
    const { group, core } = fx.melee(pattern, player);
    group.position.set(x, height, z);
    group.rotation.y = angle;
    core.rotation.x = pattern.id === 'hammer' ? -0.4 : Math.PI / 2;
    fx.effect(group, 0.3, progress => {
      group.scale.setScalar(0.85 * (1 - progress));
      if (pattern.id === 'scythe') core.rotation.z = 2 * progress - 1;
    });
  } else {
    const direction = forward(angle);
    for (let index = 0; index < successfulHits; index++) {
      const bolt = fx.bolt(pattern);
      const spread = (index - (successfulHits - 1) / 2) * 0.3;
      const startX = x - direction.x + direction.z * spread;
      const startZ = z - direction.z - direction.x * spread;
      bolt.position.set(startX, height, startZ);
      bolt.rotation.y = facing({ x: startX, z: startZ }, target);
      fx.effect(bolt, 0.23, progress => {
        bolt.position.set(startX + (x - startX) * progress, height, startZ + (z - startZ) * progress);
        bolt.scale.setScalar(1 - progress * 0.65);
      });
    }
  }
  fx.burst(x, height, z, pattern.color, 7, 0.75);
}

function dealSpellDamage(combat, session, pattern, effectId, target, attackCount, damageRatio) {
  const scale = session.player.witchPlayer ? 1 : REFERENCE_ATTACK_SCALE;
  const attackPower = pattern.ar * 0.32 * scale;
  const hits = combat.extraAttack(session, target, attackCount, damageRatio, effectId, { attackPower });
  if (hits) showSpellImpact(combat.spellEffects(), pattern, session.player, target, hits);
  return hits;
}

function createMagicPart(name, cost, description, apply) {
  return { name, cost, description, dropGroup: MAGIC_COMBO_DROP_GROUP, trigger: 'hit', element: 'magic', apply };
}

function createDirectSpellPart(effectId, patternId, name, cost, description, applySpell) {
  const pattern = WITCH_PATTERNS_BY_ID[patternId];
  return createMagicPart(name, cost, description, (combat, session, activationCount) => {
    emitSpellCast(combat, session, pattern, effectId);
    return applySpell(combat, session, activationCount, (target, attackCount, damageRatio, followUpPatternId) => {
      const impactPattern = followUpPatternId ? WITCH_PATTERNS_BY_ID[followUpPatternId] : pattern;
      if (followUpPatternId) emitSpellCast(combat, session, impactPattern, effectId);
      return dealSpellDamage(combat, session, impactPattern, effectId, target, attackCount, damageRatio);
    });
  });
}

function createAreaSpellPart(id, patternId, name, cost, description, { radius, interval, pulses, impact }) {
  const pattern = WITCH_PATTERNS_BY_ID[patternId];
  return {
    ...createMagicPart(name, cost, description, (combat, session, activationCount) => {
      combat.placeFields(session, activationCount, {
        id, radius, interval, lifetime: interval * pulses, color: pattern.color, layout: 'center', cancelOnInterrupt: true,
        extendable: pulses > 1,
        pulse(combat, session, field, targets) {
          emitSpellCast(combat, session, pattern, id);
          combat.spellEffects()?.ring(field.x, field.y + 0.08, field.z, pattern.color, radius * 0.6, 0.3);
          for (const target of targets) {
            const damageEnemy = ratio => dealSpellDamage(combat, session, pattern, id, target, 1, ratio);
            impact(combat, target, damageEnemy, field);
          }
        }
      });
    }),
    area: true
  };
}

function nearbyEnemiesAtSimilarHeight(combat, target, radius, limit = Infinity) {
  return combat.nearby(target, radius)
    .filter(enemy => Math.abs(enemy.y - target.y) <= 0.7)
    .slice(0, limit);
}

export const PATCH8_2_EFFECTS = Object.freeze({
  witch_astral_mark: createDirectSpellPart('witch_astral_mark', 'astral', '星標弾', 1, '星弾70%。命中した主対象に拍印を付ける。',
    (combat, { target }, activationCount, damageEnemy) => {
      const hits = damageEnemy(target, activationCount, 0.7);
      if (hits) combat.mark(target, 'rhythm', hits);
    }),
  witch_astral_seekers: createDirectSpellPart('witch_astral_seekers', 'astral', '連星追尾', 1, '主対象に星弾を3発、1発30%。拍印を1つ使うと4発になる。',
    (combat, { target }, activationCount, damageEnemy) => {
      for (let i = 0; i < activationCount; i++) {
        if (damageEnemy(target, 3, 0.3) && combat.spendMarks(target, 'rhythm', 1)) damageEnemy(target, 1, 0.3);
      }
    }),
  witch_lotus_petals: createDirectSpellPart('witch_lotus_petals', 'lotus', '紅花散華', 1, '主対象に花弾55%、周囲2.8mの近い敵2体に45%。命中で炎印を付ける。',
    (combat, { target }, activationCount, damageEnemy) => {
      for (const enemy of [target, ...nearbyEnemiesAtSimilarHeight(combat, target, 2.8, 2)]) {
        const hits = damageEnemy(enemy, activationCount, enemy === target ? 0.55 : 0.45);
        if (hits) combat.mark(enemy, 'blaze', hits);
      }
    }),
  witch_lotus_bloom: createAreaSpellPart('witch_lotus_bloom', 'lotus', '火冠の開花', 2,
    '0.6秒後、設置地点の半径2.5mに花弾65%。敵の炎印を2つまで使い、1つにつき30%分加算する。', {
      radius: 2.5, interval: 0.6, pulses: 1,
      impact(combat, enemy, damageEnemy) {
        const marks = Math.min(2, combat.markCount(enemy, 'blaze'));
        if (damageEnemy((65 + 30 * marks) / 100)) combat.spendMarks(enemy, 'blaze', marks);
      }
    }),
  witch_frost_needles: createDirectSpellPart('witch_frost_needles', 'frost', '霜針弾', 1, '氷針を2発、1発37%。1発以上命中したら破印を付ける。',
    (combat, { target }, activationCount, damageEnemy) => {
      for (let i = 0; i < activationCount; i++) {
        if (damageEnemy(target, 2, 0.37)) combat.mark(target, 'execution');
      }
    }),
  witch_frost_shatter: createDirectSpellPart('witch_frost_shatter', 'frost', '氷晶破砕', 1,
    '氷晶55%。破印がある相手に命中すると破印を1つ使い、重力槌32%を同時に放つ。',
    (combat, { target }, activationCount, damageEnemy) => {
      for (let i = 0; i < activationCount; i++) {
        if (damageEnemy(target, 1, 0.55) && combat.spendMarks(target, 'execution', 1)) damageEnemy(target, 1, 0.32, 'hammer');
      }
    }),
  witch_thunder_sigil: createAreaSpellPart('witch_thunder_sigil', 'thunder', '雷標落とし', 1,
    '0.65秒後、設置地点の半径1.45mに落雷105%。命中した敵に拍印を付ける。', {
      radius: 1.45, interval: 0.65, pulses: 1,
      impact(combat, enemy, damageEnemy) {
        if (damageEnemy(1.05)) combat.mark(enemy, 'rhythm');
      }
    }),
  witch_thunder_bridge: createDirectSpellPart('witch_thunder_bridge', 'thunder', '雷門渡り', 2,
    '主対象に落雷65%と虹光30%。周囲3.3mにいる拍印持ちの敵を近い順に2体まで、落雷68%で攻撃。',
    (combat, { target }, activationCount, damageEnemy) => {
      const rhythmMarkedEnemies = nearbyEnemiesAtSimilarHeight(combat, target, 3.3)
        .filter(enemy => combat.markCount(enemy, 'rhythm'))
        .slice(0, 2);
      damageEnemy(target, activationCount, 0.65);
      damageEnemy(target, activationCount, 0.3, 'prism');
      for (const enemy of rhythmMarkedEnemies) damageEnemy(enemy, activationCount, 0.68);
    }),
  witch_eclipse_mark: createDirectSpellPart('witch_eclipse_mark', 'eclipse', '月影蝕', 1, '黒月弾70%。命中した主対象に毒印を2つ付ける。',
    (combat, { target }, activationCount, damageEnemy) => {
      const hits = damageEnemy(target, activationCount, 0.7);
      if (hits) combat.mark(target, 'venom', 2 * hits);
    }),
  witch_eclipse_veil: createDirectSpellPart('witch_eclipse_veil', 'eclipse', '黒月反照', 2,
    '主対象と周囲2.6mの近い敵2体に黒月弾45%。コンボ毒か毒印を持つ敵には80%。',
    (combat, { target }, activationCount, damageEnemy) => {
      for (const enemy of [target, ...nearbyEnemiesAtSimilarHeight(combat, target, 2.6, 2)]) {
        const poisoned = combat.markCount(enemy, 'venom') || combat.poisonCount(enemy);
        damageEnemy(enemy, activationCount, poisoned ? 0.8 : 0.45);
      }
    }),
  witch_spiral_return: createDirectSpellPart('witch_spiral_return', 'spiral', '翠嵐の螺旋', 1,
    '結晶弾3発、1発31%。すべて命中したらスタミナを4回復し、主対象に拍印を付ける。',
    (combat, { player, target }, activationCount, damageEnemy) => {
      for (let i = 0; i < activationCount; i++) {
        if (damageEnemy(target, 3, 0.31) !== 3) continue;
        player.stamina = Math.min(player.maxStamina, player.stamina + 4);
        combat.mark(target, 'rhythm');
      }
    }),
  witch_spiral_gust: createDirectSpellPart('witch_spiral_gust', 'spiral', '翠嵐の吹返し', 1,
    '主対象と周囲2.7mの近い敵3体に結晶弾45%。拍印を持つ敵には80%。',
    (combat, { target }, activationCount, damageEnemy) => {
      for (const enemy of [target, ...nearbyEnemiesAtSimilarHeight(combat, target, 2.7, 3)]) {
        damageEnemy(enemy, activationCount, combat.markCount(enemy, 'rhythm') ? 0.8 : 0.45);
      }
    }),
  witch_prism_cross: createDirectSpellPart('witch_prism_cross', 'prism', '虹門交差', 1,
    '虹光を2発、1発40%。1発以上命中すると、炎印・毒印・破印・拍印の順で未所持の印を1つ付ける。',
    (combat, { target }, activationCount, damageEnemy) => {
      for (let i = 0; i < activationCount; i++) {
        if (!damageEnemy(target, 2, 0.4)) continue;
        const missingMarkGroup = MARK_GROUPS_IN_PRIORITY_ORDER.find(group => !combat.markCount(target, group));
        if (missingMarkGroup) combat.mark(target, missingMarkGroup);
      }
    }),
  witch_prism_focus: createDirectSpellPart('witch_prism_focus', 'prism', '七色収束', 2,
    '虹光55%。主対象が持つ印の種類ごとに22%分加算する。',
    (combat, { target }, activationCount, damageEnemy) => {
      damageEnemy(target, activationCount, (55 + 22 * combat.markKinds(target).length) / 100);
    }),
  witch_scythe_arc: createDirectSpellPart('witch_scythe_arc', 'scythe', '月鎌の弧', 1,
    '主対象を魔鎌60%、周囲2.3mの近い敵2体を50%で斬る。命中で毒印を付ける。',
    (combat, { target }, activationCount, damageEnemy) => {
      for (const enemy of [target, ...nearbyEnemiesAtSimilarHeight(combat, target, 2.3, 2)]) {
        const hits = damageEnemy(enemy, activationCount, enemy === target ? 0.6 : 0.5);
        if (hits) combat.mark(enemy, 'venom', hits);
      }
    }),
  witch_scythe_drain: createDirectSpellPart('witch_scythe_drain', 'scythe', '月鎌の吸魂', 1,
    '主対象に魔鎌65%。命中でHPを2回復し、毒印を1つ使った場合はHPを5回復する。',
    (combat, { player, target }, activationCount, damageEnemy) => {
      for (let i = 0; i < activationCount; i++) {
        if (!damageEnemy(target, 1, 0.65)) continue;
        const healing = combat.spendMarks(target, 'venom', 1) ? 5 : 2;
        player.hp = Math.min(player.maxHp, player.hp + healing);
      }
    }),
  witch_lance_pair: createDirectSpellPart('witch_lance_pair', 'lance', '金環の連槍', 1,
    '魔槍を2発、1発45%。両方が命中すると破印を付ける。',
    (combat, { target }, activationCount, damageEnemy) => {
      for (let i = 0; i < activationCount; i++) {
        if (damageEnemy(target, 2, 0.45) === 2) combat.mark(target, 'execution');
      }
    }),
  witch_lance_pierce: createDirectSpellPart('witch_lance_pierce', 'lance', '金環の貫槍', 2,
    '主対象に魔槍90%。主対象の奥4m以内、攻撃線から左右0.8m以内の最も近い敵を75%で貫く。',
    (combat, { player, target }, activationCount, damageEnemy) => {
      const attackDirection = forward(facing(player, target));
      const enemyBehindTarget = nearbyEnemiesAtSimilarHeight(combat, target, 4).find(enemy => {
        const offsetX = enemy.x - target.x;
        const offsetZ = enemy.z - target.z;
        const distanceAlongAttack = offsetX * attackDirection.x + offsetZ * attackDirection.z;
        return distanceAlongAttack > 0 && Math.abs(offsetX * attackDirection.z - offsetZ * attackDirection.x) <= 0.8;
      });
      damageEnemy(target, activationCount, 0.9);
      if (enemyBehindTarget) damageEnemy(enemyBehindTarget, activationCount, 0.75);
    }),
  witch_hammer_crush: createDirectSpellPart('witch_hammer_crush', 'hammer', '重星の砕撃', 1,
    '主対象に魔槌90%。命中で破印を付け、コンボ終了後に体勢値を16削る。',
    (combat, session, activationCount, damageEnemy) => {
      const hits = damageEnemy(session.target, activationCount, 0.9);
      if (!hits) return;
      combat.mark(session.target, 'execution', hits);
      session.patch8.poiseDamage += 16 * hits;
    }),
  witch_hammer_quake: createAreaSpellPart('witch_hammer_quake', 'hammer', '重星の余震', 2,
    '0.7秒おきに2回、設置地点の半径2.3mに余震45%。破印を持つ敵には75%。', {
      radius: 2.3, interval: 0.7, pulses: 2,
      impact(combat, enemy, damageEnemy) {
        damageEnemy(combat.markCount(enemy, 'execution') ? 0.75 : 0.45);
      }
    }),
  witch_astral_transmute: createDirectSpellPart('witch_astral_transmute', 'astral', '星拍の転印', 1,
    '星弾65%。命中すると、主対象の拍印を1つ使って破印を1つ付ける。',
    (combat, { target }, activationCount, damageEnemy) => {
      const spent = combat.spendMarks(target, 'rhythm', damageEnemy(target, activationCount, 0.65));
      if (spent) combat.mark(target, 'execution', spent);
    }),
  witch_lotus_venom: createDirectSpellPart('witch_lotus_venom', 'lotus', '紅花の毒火', 1,
    '花弾55%。命中時に炎印を1つ使うとコンボ毒を1スタック付ける。毒印もあれば2スタック。',
    (combat, { target, patch8 }, activationCount, damageEnemy) => {
      const stacks = combat.markCount(target, 'venom') ? 2 : 1;
      const spent = combat.spendMarks(target, 'blaze', damageEnemy(target, activationCount, 0.55));
      if (spent) combat.applyPoison(target, spent * stacks * patch8.poisonMultiplier, 'witch_lotus_venom');
    }),
  witch_frost_echo: createDirectSpellPart('witch_frost_echo', 'frost', '氷針反響', 1,
    '氷針60%。命中時、このコンボで蓄えているすべての残響撃に武器攻撃力25%分を加算する。',
    (_combat, { target, patch8 }, activationCount, damageEnemy) => {
      const hits = damageEnemy(target, activationCount, 0.6);
      for (const echo of patch8.echoes) echo.percent += 25 * hits;
    }),
  witch_thunder_convergence: createAreaSpellPart('witch_thunder_convergence', 'thunder', '紫電共鳴', 2,
    '0.75秒後、半径2.2mに落雷55%。敵の足元で重なる他の床1種類につき25%分加算（最大2種類）。重なりがある敵への命中で拍印を付ける。', {
      radius: 2.2, interval: 0.75, pulses: 1,
      impact(combat, enemy, damageEnemy, field) {
        const overlaps = Math.min(2, combat.overlappingFields(field, enemy));
        if (damageEnemy((55 + 25 * overlaps) / 100) && overlaps) combat.mark(enemy, 'rhythm');
      }
    }),
  witch_eclipse_contagion: createDirectSpellPart('witch_eclipse_contagion', 'eclipse', '黒月の伝毒', 2,
    '黒月弾65%。コンボ毒のある主対象に命中すると、周囲2.7mの近い敵2体にも40%で攻撃し、命中した敵にコンボ毒を1スタック付ける。',
    (combat, { target, patch8 }, activationCount, damageEnemy) => {
      const poisoned = combat.poisonCount(target) > 0;
      const hits = damageEnemy(target, activationCount, 0.65);
      if (!poisoned || !hits) return;
      for (const enemy of nearbyEnemiesAtSimilarHeight(combat, target, 2.7, 2)) {
        const spreadHits = damageEnemy(enemy, hits, 0.4);
        if (spreadHits) combat.applyPoison(enemy, spreadHits * patch8.poisonMultiplier, 'witch_eclipse_contagion');
      }
    }),
  witch_spiral_offbeat: createDirectSpellPart('witch_spiral_offbeat', 'spiral', '翠嵐の異拍', 1,
    '結晶弾55%。命中時、同じコンボで直前に命中した段とR1/R2が異なると、拍印1つを使うごとにスタミナを12回復する。',
    (combat, session, activationCount, damageEnemy) => {
      const { player, target, attacks, strike } = session;
      const hits = damageEnemy(target, activationCount, 0.55);
      const previous = previousAttack(session);
      if (!hits || previous === null || previous === attacks[strike - 1]) return;
      const spent = combat.spendMarks(target, 'rhythm', hits);
      player.stamina = Math.min(player.maxStamina, player.stamina + 12 * spent);
    }),
  witch_prism_imprint: createDirectSpellPart('witch_prism_imprint', 'prism', '虹紋写し', 2,
    '虹光65%。印を持つ主対象に命中すると、周囲3mの近い敵2体にも虹光45%。命中した敵に主対象から未所持の印を1つ写す。',
    (combat, { target }, activationCount, damageEnemy) => {
      const marks = MARK_GROUPS_IN_PRIORITY_ORDER.filter(group => combat.markCount(target, group));
      const hits = damageEnemy(target, activationCount, 0.65);
      if (!marks.length || !hits) return;
      for (const enemy of nearbyEnemiesAtSimilarHeight(combat, target, 3, 2)) {
        const spreadHits = damageEnemy(enemy, hits, 0.45);
        for (const group of marks.filter(group => !combat.markCount(enemy, group)).slice(0, spreadHits)) {
          combat.mark(enemy, group);
        }
      }
    }),
  witch_scythe_reaping: createDirectSpellPart('witch_scythe_reaping', 'scythe', '月鎌の返命', 1,
    '魔鎌65%。コンボ毒のある敵に命中すると、次の致命で実ダメージの20%分のHPを回復する。',
    (combat, { target }, activationCount, damageEnemy) => {
      const poisoned = combat.poisonCount(target) > 0;
      const hits = damageEnemy(target, activationCount, 0.65);
      if (poisoned && hits) combat.addCriticalBuff('witch_scythe_reaping', { healingRatio: 0.2 }, hits);
    }),
  witch_lance_pin: createDirectSpellPart('witch_lance_pin', 'lance', '金環の楔', 1,
    '主対象に魔槍70%。同じコンボの貫き刃か両翼斬が命中した周囲4mの近い敵2体にも65%で追撃し、命中で破印を付ける。',
    (combat, { target, patch8 }, activationCount, damageEnemy) => {
      damageEnemy(target, activationCount, 0.7);
      const formationTargets = nearbyEnemiesAtSimilarHeight(combat, target, 4)
        .filter(enemy => patch8.formationHits.has(enemy))
        .slice(0, 2);
      for (const enemy of formationTargets) {
        const hits = damageEnemy(enemy, activationCount, 0.65);
        if (hits) combat.mark(enemy, 'execution', hits);
      }
    }),
  witch_hammer_pressure: createDirectSpellPart('witch_hammer_pressure', 'hammer', '重星の圧砕', 1,
    '魔槌70%。このコンボで先に蓄えた体勢削り1につき威力を1%分加算（最大30%分）。体勢削りは消費しない。',
    (_combat, { target, patch8 }, activationCount, damageEnemy) => {
      damageEnemy(target, activationCount, (70 + Math.min(30, patch8.poiseDamage)) / 100);
    })
});

export function installPatch8_2(context, options = {}) {
  return installPatch8_1(context, {
    ...options,
    effects: { ...(options.effects ?? PATCH8_EFFECTS), ...PATCH8_2_EFFECTS },
    dropGroups: { ...options.dropGroups, [MAGIC_COMBO_DROP_GROUP]: '魔法コンボ' }
  });
}
