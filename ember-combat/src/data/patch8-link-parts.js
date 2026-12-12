export const PATCH8_LINK_PARTS = {
  blaze_seed: {
    name: '火種の印', dropGroup: 'blaze', cost: 1, trigger: 'hit', element: 'fire',
    description: '炎印を2つ付け、武器攻撃力25%で炎の追撃。',
    apply(combat, stage, count) {
      combat.mark(stage.target, 'blaze', 2 * count);
      combat.extraAttack(stage, stage.target, count, 0.25, 'blaze_seed');
    }
  },
  blaze_brand: {
    name: '焼印撃', dropGroup: 'blaze', cost: 1, trigger: 'hit', element: 'fire',
    description: '武器攻撃力25%で炎の追撃。既存の炎印1つにつき16%分加算し、炎印を1つ足す。',
    apply(combat, stage, count) {
      const ratio = 0.25 + 0.16 * combat.markCount(stage.target, 'blaze');
      combat.mark(stage.target, 'blaze', count);
      combat.extraAttack(stage, stage.target, count, ratio, 'blaze_brand');
    }
  },
  blaze_spread: {
    name: '渡り火', dropGroup: 'blaze', cost: 1, trigger: 'hit', element: 'fire',
    description: '主対象と3m以内の近い敵2体に炎印を付け、武器攻撃力20%で攻撃。',
    apply(combat, stage, count) {
      combat.mark(stage.target, 'blaze', count);
      combat.extraAttack(stage, stage.target, count, 0.2, 'blaze_spread');
      for (const enemy of combat.nearby(stage.target, 3).slice(0, 2)) {
        combat.mark(enemy, 'blaze', count);
        combat.extraAttack(stage, enemy, count, 0.2, 'blaze_spread');
      }
    }
  },
  blaze_caustic: {
    name: '蝕火', dropGroup: 'blaze', cost: 1, trigger: 'hit', element: 'fire',
    description: '炎印を付け、武器攻撃力28%で追撃。すでに毒印かコンボ毒を持つ相手には70%。',
    apply(combat, stage, count) {
      const poisoned = combat.markCount(stage.target, 'venom') > 0 || combat.poisonCount(stage.target) > 0;
      combat.mark(stage.target, 'blaze', count);
      combat.extraAttack(stage, stage.target, count, poisoned ? 0.7 : 0.28, 'blaze_caustic');
    }
  },
  blaze_release: {
    name: '熔印解放', dropGroup: 'blaze', cost: 2, trigger: 'hit', element: 'fire',
    description: '既存の炎印を2つまで使い、主対象と2.6m以内の敵2体に炎撃。武器攻撃力30%に、使った印1つにつき22%分加算し、炎印を1つ残す。',
    apply(combat, stage, count) {
      for (let use = 0; use < count; use++) {
        const targets = [stage.target, ...combat.nearby(stage.target, 2.6).slice(0, 2)];
        const spent = combat.spendMarks(stage.target, 'blaze', 2);
        combat.mark(stage.target, 'blaze');
        for (const enemy of targets) combat.extraAttack(stage, enemy, 1, 0.3 + spent * 0.22, 'blaze_release');
      }
    }
  },
  venom_seed: {
    name: '毒種の印', dropGroup: 'venom', cost: 1, trigger: 'hit',
    description: '毒印を2つ付け、武器攻撃力20%で追撃。炎印のある相手にはコンボ毒も1スタック付ける。',
    apply(combat, stage, count) {
      const burning = combat.markCount(stage.target, 'blaze') > 0;
      combat.mark(stage.target, 'venom', count * 2);
      if (burning) combat.applyPoison(stage.target, count * stage.patch8.poisonMultiplier, 'venom_seed');
      combat.extraAttack(stage, stage.target, count, 0.2, 'venom_seed');
    }
  },
  venom_loaded_fang: {
    name: '蓄毒牙', dropGroup: 'venom', cost: 2, trigger: 'hit',
    description: 'コンボ毒を1スタック付ける。既存の毒印1つにつきさらに1スタック、最大3。発動後は毒印を1つ足す。',
    apply(combat, stage, count) {
      const stacks = 1 + Math.min(2, combat.markCount(stage.target, 'venom'));
      combat.mark(stage.target, 'venom', count);
      combat.applyPoison(stage.target, stacks * count * stage.patch8.poisonMultiplier, 'venom_loaded_fang');
    }
  },
  venom_spread: {
    name: '疫渡り', dropGroup: 'venom', cost: 1, trigger: 'hit',
    description: '主対象に毒印を付け25%で追撃。3m以内で何らかの印を持つ近い敵2体にも毒印とコンボ毒を1つずつ付ける。',
    apply(combat, stage, count) {
      combat.mark(stage.target, 'venom', count);
      combat.extraAttack(stage, stage.target, count, 0.25, 'venom_spread');
      for (const enemy of combat.nearby(stage.target, 3).filter(target => combat.markKinds(target).length > 0).slice(0, 2)) {
        combat.mark(enemy, 'venom', count);
        combat.applyPoison(enemy, count * stage.patch8.poisonMultiplier, 'venom_spread');
      }
    }
  },
  venom_renewal: {
    name: '毒吸い', dropGroup: 'venom', cost: 1, trigger: 'hit',
    description: 'HPを2回復。既存の毒印を2つまで吸い、印1つにつきHPをさらに2回復。毒印を1つ残す。',
    apply(combat, stage, count) {
      const spent = combat.spendMarks(stage.target, 'venom', 2 * count);
      stage.player.hp = Math.min(stage.player.maxHp, stage.player.hp + 2 * (count + spent));
      combat.mark(stage.target, 'venom', count);
    }
  },
  venom_corrosion: {
    name: '腐蝕の刻', dropGroup: 'venom', cost: 1, trigger: 'hit',
    description: '毒印を付け、武器攻撃力20%で追撃。コンボ毒1スタックにつき10%分加算（最大3）。破印があるとさらに25%分加算。',
    apply(combat, stage, count) {
      const poison = Math.min(3, combat.poisonCount(stage.target));
      const broken = combat.markCount(stage.target, 'execution') > 0;
      combat.mark(stage.target, 'venom', count);
      combat.extraAttack(stage, stage.target, count, 0.2 + 0.1 * poison + (broken ? 0.25 : 0), 'venom_corrosion');
    }
  },
  execution_seed: {
    name: '破紋', dropGroup: 'execution', cost: 1, trigger: 'hit',
    description: '破印を2つ付け、コンボ終了時に体勢値を12追加で削る。',
    apply(combat, stage, count) {
      combat.mark(stage.target, 'execution', 2 * count);
      stage.patch8.poiseDamage += 12 * count;
    }
  },
  execution_pile: {
    name: '崩し杭', dropGroup: 'execution', cost: 1, trigger: 'hit',
    description: '既存の破印を2つまで使う。体勢値をコンボ終了時に8と、使った印1つにつきさらに14削る。破印を1つ残す。',
    apply(combat, stage, count) {
      const spent = combat.spendMarks(stage.target, 'execution', 2 * count);
      stage.patch8.poiseDamage += 8 * count + 14 * spent;
      combat.mark(stage.target, 'execution', count);
    }
  },
  execution_sentence: {
    name: '介錯予告', dropGroup: 'execution', cost: 1, trigger: 'after',
    description: '次の致命ダメージを10%強化。既存の破印1つにつきさらに7ポイント加算し、破印を1つ足す。',
    apply(combat, stage, count) {
      const damageBonus = 0.1 + 0.07 * combat.markCount(stage.target, 'execution');
      combat.addCriticalBuff('execution_sentence', { damageBonus }, count);
      combat.mark(stage.target, 'execution', count);
    }
  },
  execution_harvest: {
    name: '返命の印', dropGroup: 'execution', cost: 1, trigger: 'after',
    description: '次の致命で実ダメージの10%を回復。主対象がすでに持つ印1種類につきさらに5ポイント。破印を1つ付ける。',
    apply(combat, stage, count) {
      const healingRatio = 0.1 + 0.05 * combat.markKinds(stage.target).length;
      combat.addCriticalBuff('execution_harvest', { healingRatio }, count);
      combat.mark(stage.target, 'execution', count);
    }
  },
  execution_gate: {
    name: '処断の門', dropGroup: 'execution', cost: 2, trigger: 'after',
    description: '8秒間、致命のダメージを12%増加。主対象にある破印以外の印1種類につきさらに7ポイント。致命ごとにスタミナを10回復し、発動時に破印を1つ付ける。',
    apply(combat, stage, count) {
      const otherMarks = combat.markKinds(stage.target).filter(group => group !== 'execution').length;
      combat.addCriticalBuff('execution_gate', { damageBonus: 0.12 + 0.07 * otherMarks, stamina: 10 }, 1, 8);
      combat.mark(stage.target, 'execution', count);
    }
  },
  rhythm_seed: {
    name: '拍の種', dropGroup: 'rhythm', cost: 1, trigger: 'after',
    description: '拍印を2つ付け、スタミナを6回復。',
    apply(combat, stage, count) {
      combat.mark(stage.target, 'rhythm', 2 * count);
      stage.player.stamina = Math.min(stage.player.maxStamina, stage.player.stamina + 6 * count);
    }
  },
  rhythm_return: {
    name: '返拍', dropGroup: 'rhythm', cost: 1, trigger: 'after',
    description: 'スタミナを6回復。既存の拍印2つまでを使い、印1つにつきさらに7回復。拍印を1つ残す。',
    apply(combat, stage, count) {
      const spent = combat.spendMarks(stage.target, 'rhythm', 2 * count);
      stage.player.stamina = Math.min(stage.player.maxStamina, stage.player.stamina + 6 * count + 7 * spent);
      combat.mark(stage.target, 'rhythm', count);
    }
  },
  rhythm_layers: {
    name: '重ね拍', dropGroup: 'rhythm', cost: 2, trigger: 'hit',
    description: '武器攻撃力25%で追撃。既存の印1種類につき20%分加算し、拍印を1つ足す。',
    apply(combat, stage, count) {
      const ratio = 0.25 + 0.2 * combat.markKinds(stage.target).length;
      combat.mark(stage.target, 'rhythm', count);
      combat.extraAttack(stage, stage.target, count, ratio, 'rhythm_layers');
    }
  },
  rhythm_guard: {
    name: '護拍', dropGroup: 'rhythm', cost: 1, trigger: 'after',
    description: '次の直接被ダメージを15%軽減。既存の印1種類につきさらに5ポイント。拍印を付け、効果はコンボ終了から8秒。',
    apply(combat, stage, count) {
      const reduction = 0.15 + 0.05 * combat.markKinds(stage.target).length;
      combat.addGuard(stage, count, reduction, 8, 'rhythm_guard');
      combat.mark(stage.target, 'rhythm', count);
    }
  },
  rhythm_spread: {
    name: '拍子渡し', dropGroup: 'rhythm', cost: 1, trigger: 'hit',
    description: '主対象と3m以内の近い敵2体に拍印。スタミナを4回復し、巻き込んだ敵にすでに印があれば1体につきさらに4回復。',
    apply(combat, stage, count) {
      const neighbors = combat.nearby(stage.target, 3).slice(0, 2);
      const marked = neighbors.filter(enemy => combat.markKinds(enemy).length > 0).length;
      combat.mark(stage.target, 'rhythm', count);
      for (const enemy of neighbors) combat.mark(enemy, 'rhythm', count);
      stage.player.stamina = Math.min(stage.player.maxStamina, stage.player.stamina + 4 * count * (1 + marked));
    }
  }
};
