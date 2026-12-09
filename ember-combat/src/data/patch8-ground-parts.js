function groundPart(id, name, cost, trigger, description, field, element) {
  return {
    name, cost, trigger, description, dropGroup: 'ground', element,
    apply: (combat, session, count) => combat.placeFields(session, count, { id, extendable: true, ...field })
  };
}

export const PATCH8_GROUND_PARTS = {
  ground_resonance: groundPart('ground_resonance', '共鳴陣', 2, 'hit',
    '4秒の床。刻印の種類ごとに波の威力が増す。初めて刻印持ちを捉えた波で、床内の敵に刻印を1個ずつ伝える。', {
      layout: 'center', radius: 2.45, lifetime: 4, interval: 0.8, color: 0xc08aff,
      pulse(combat, session, field, targets) {
        const marked = targets.map(enemy => ({ enemy, kinds: combat.markKinds(enemy) }));
        const shared = field.resonated ? [] : [...new Set(marked.flatMap(({ kinds }) => kinds))];
        if (shared.length) field.resonated = true;
        for (const { enemy, kinds } of marked) {
          if (!combat.extraAttack(session, enemy, 1, 0.16 + kinds.length * 0.15, 'ground_resonance')) continue;
          for (const group of shared) {
            if (!kinds.includes(group)) combat.mark(enemy, group);
          }
        }
      }
    }),
  ground_flame_fan: groundPart('ground_flame_fan', '三叉火走り', 1, 'after',
    '前方に3つの小さな炎の床を3秒敷く。各床の初回命中で炎印を付け、毒印のある敵には威力が上がる。', {
      layout: 'fan', radius: 1.4, lifetime: 3, interval: 0.6, color: 0xff7a3c,
      pulse(combat, session, field, targets) {
        const marked = field.marked ??= new WeakSet();
        for (const enemy of targets) {
          const ratio = combat.markCount(enemy, 'venom') ? 0.28 : 0.16;
          if (combat.extraAttack(session, enemy, 1, ratio, 'ground_flame_fan') && !marked.has(enemy)) {
            marked.add(enemy);
            combat.mark(enemy, 'blaze');
          }
        }
      }
    }, 'fire'),
  ground_venom_pool: groundPart('ground_venom_pool', '毒煙溜まり', 2, 'hit',
    '3.6秒の毒床。敵ごとに初めて命中したとき毒1と毒印1を付ける。すでに毒印がある敵には毒2。', {
      layout: 'center', radius: 2.1, lifetime: 3.6, interval: 0.9, color: 0x81dc52,
      pulse(combat, session, field, targets) {
        const poisoned = field.poisoned ??= new WeakSet();
        for (const enemy of targets) {
          if (!combat.extraAttack(session, enemy, 1, 0.12, 'ground_venom_pool') || poisoned.has(enemy)) continue;
          poisoned.add(enemy);
          const stacks = combat.markCount(enemy, 'venom') ? 2 : 1;
          combat.applyPoison(enemy, stacks * session.patch8.poisonMultiplier, 'ground_venom_pool');
          combat.mark(enemy, 'venom');
        }
      }
    }),
  ground_flame_fuse: groundPart('ground_flame_fuse', '焦土導火線', 2, 'after',
    '直線に床を3つ敷き、1.2秒ごとに爆ぜる。敵の炎印を最大2個使い、使った個数に応じて威力が上がる。', {
      layout: 'line', radius: 1.65, lifetime: 2.5, interval: 1.2, color: 0xffb33b,
      pulse(combat, session, _field, targets) {
        for (const enemy of targets) {
          const sparks = Math.min(2, combat.markCount(enemy, 'blaze'));
          if (combat.extraAttack(session, enemy, 1, 0.23 + sparks * 0.3, 'ground_flame_fuse') && sparks) {
            combat.spendMarks(enemy, 'blaze', sparks);
          }
        }
      }
    }, 'fire'),
  ground_execution: groundPart('ground_execution', '処刑床', 1, 'hit',
    '4秒の床。敵の破印の数に応じて波の威力が上がり、残りHP40%以下ならさらに増す。', {
      layout: 'center', radius: 2, lifetime: 4, interval: 0.8, color: 0xe06473,
      pulse(combat, session, _field, targets) {
        for (const enemy of targets) {
          const ratio = 0.2 + combat.markCount(enemy, 'execution') * 0.13 + (enemy.hp <= enemy.maxHp * 0.4 ? 0.17 : 0);
          combat.extraAttack(session, enemy, 1, ratio, 'ground_execution');
        }
      }
    }),
  ground_tempo: groundPart('ground_tempo', '拍子場', 1, 'after',
    '足元に4秒の床。床に乗っていると波ごとにスタミナを5回復し、拍印を持つ床内の敵1体につき3追加（最大2体）。', {
      layout: 'player', radius: 2.5, lifetime: 4, interval: 0.8, color: 0x69dae6,
      pulse(combat, session, field, targets) {
        const player = session.player;
        if (Math.hypot(player.x - field.x, player.z - field.z) <= 2.5 && Math.abs(player.y - field.y) <= 1) {
          const marked = targets.filter(enemy => combat.markCount(enemy, 'rhythm')).length;
          player.stamina = Math.min(player.maxStamina, player.stamina + 5 + 3 * Math.min(2, marked));
        }
        for (const enemy of targets) combat.extraAttack(session, enemy, 1, 0.15, 'ground_tempo');
      }
    }),
  ground_remedy: groundPart('ground_remedy', '薬草床', 1, 'after',
    '4秒の回復床。衝撃波が当たるとHPを1回復し、毒や毒印がある敵への命中ごとに2追加（1波最大5）。', {
      layout: 'center', radius: 2.25, lifetime: 4, interval: 1, color: 0x89e5a4,
      pulse(combat, session, _field, targets) {
        let hits = 0;
        let poisoned = 0;
        for (const enemy of targets) {
          const hasPoison = combat.poisonCount(enemy) || combat.markCount(enemy, 'venom');
          if (combat.extraAttack(session, enemy, 1, 0.13, 'ground_remedy')) {
            hits++;
            if (hasPoison) poisoned++;
          }
        }
        if (hits) session.player.hp = Math.min(session.player.maxHp, session.player.hp + 1 + 2 * Math.min(2, poisoned));
      }
    }),
  ground_pursuit: groundPart('ground_pursuit', '追い込み杭', 1, 'after',
    '直線に杭の床を3つ、3.25秒敷く。それぞれ中心に最も近い敵だけを狙い、その敵に2種類以上の刻印があると威力が2倍。', {
      layout: 'line', radius: 1.2, lifetime: 3.25, interval: 0.65, color: 0xf3d995,
      pulse(combat, session, field, targets) {
        const enemy = targets.reduce((nearest, target) => {
          if (!nearest || Math.hypot(target.x - field.x, target.z - field.z) <
            Math.hypot(nearest.x - field.x, nearest.z - field.z)) return target;
          return nearest;
        }, null);
        if (enemy) combat.extraAttack(session, enemy, 1, combat.markKinds(enemy).length >= 2 ? 0.5 : 0.25, 'ground_pursuit');
      }
    }),
  ground_hunt: groundPart('ground_hunt', '猟陣の門', 1, 'after',
    '4秒の床。破印のある敵に初めて波が当たると、6秒間、自分の致命ダメージが20%増える。', {
      layout: 'center', radius: 2.45, lifetime: 4, interval: 0.8, color: 0xd689e4,
      pulse(combat, session, field, targets) {
        for (const enemy of targets) {
          const marked = !field.granted && combat.markCount(enemy, 'execution');
          if (combat.extraAttack(session, enemy, 1, 0.19, 'ground_hunt') && marked) {
            field.granted = true;
            combat.addCriticalBuff('ground_hunt', { damageBonus: 0.2 }, 1, 6);
          }
        }
      }
    }),
  ground_conductor: groundPart('ground_conductor', '導雷床', 1, 'after',
    '4.2秒の雷床。他の種類の床と重なった敵には、重なる床の種類ごとに波の威力が増す（最大2種類）。', {
      layout: 'center', radius: 2.2, lifetime: 4.2, interval: 0.7, color: 0x75a9ff,
      pulse(combat, session, field, targets) {
        for (const enemy of targets) {
          const overlaps = Math.min(2, combat.overlappingFields(field, enemy));
          combat.extraAttack(session, enemy, 1, 0.17 + overlaps * 0.2, 'ground_conductor');
        }
      }
    }, 'lightning')
};
