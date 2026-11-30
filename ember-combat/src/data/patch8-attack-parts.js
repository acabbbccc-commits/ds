import { forward } from '../core/math.js';

const LINE_HALF_WIDTH = 0.9;
const FORMATION_HEIGHT = 0.7;

export function previousAttack({ attacks, patch8 }) {
  const previousStrike = [...patch8.contacted].at(-2);
  return previousStrike === undefined ? null : attacks[previousStrike - 1];
}

export function releaseAttackEchoes(combat, stage) {
  for (const { effectId, percent } of stage.patch8.echoes.splice(0)) {
    combat.extraAttack(stage, stage.target, 1, percent / 100, effectId);
  }
}

function formationTargets(combat, { player, target }, radius) {
  const axis = forward(player.angle);
  return combat.nearby(target, radius).filter(enemy => Math.abs(enemy.y - target.y) <= FORMATION_HEIGHT).map(enemy => {
    const x = enemy.x - target.x;
    const z = enemy.z - target.z;
    return { enemy, ahead: x * axis.x + z * axis.z, side: x * axis.z - z * axis.x };
  });
}

export const PATCH8_ATTACK_PARTS = {
  cadence_switch: {
    name: '返し刃', dropGroup: 'cadence', cost: 1, trigger: 'hit',
    description: '武器攻撃力25%で追撃。同じコンボで直前に命中した段とR1/R2が異なると55%。',
    apply(combat, stage, count) {
      const previous = previousAttack(stage);
      const switches = previous !== null && previous !== stage.attacks[stage.strike - 1];
      combat.extraAttack(stage, stage.target, count, switches ? 0.55 : 0.25, 'cadence_switch');
    }
  },
  cadence_same: {
    name: '重ね斬り', dropGroup: 'cadence', cost: 1, trigger: 'hit',
    description: '武器攻撃力25%で追撃。同じコンボで直前に命中した段とR1/R2が同じだと55%。',
    apply(combat, stage, count) {
      const same = previousAttack(stage) === stage.attacks[stage.strike - 1];
      combat.extraAttack(stage, stage.target, count, same ? 0.55 : 0.25, 'cadence_same');
    }
  },
  cadence_finish: {
    name: '結び斬り', dropGroup: 'cadence', cost: 2, trigger: 'hit',
    description: '武器攻撃力35%で追撃。同じコンボで自段より前に命中した段1つにつき25%分加算。',
    apply(combat, stage, count) {
      const ratio = (35 + 25 * (stage.patch8.contacted.size - 1)) / 100;
      combat.extraAttack(stage, stage.target, count, ratio, 'cadence_finish');
    }
  },
  echo_seed: {
    name: '残響刻み', dropGroup: 'echo', cost: 1, trigger: 'hit',
    description: '武器攻撃力45%の追撃を蓄える。蓄えた追撃は最後の基本攻撃後に命中する。',
    apply(_combat, stage, count) {
      for (let i = 0; i < count; i++) stage.patch8.echoes.push({ effectId: 'echo_seed', percent: 45 });
    }
  },
  echo_amplify: {
    name: '響き重ね', dropGroup: 'echo', cost: 1, trigger: 'hit',
    description: '蓄えている追撃すべてに武器攻撃力20%分を加え、さらに25%の追撃を1回蓄える。',
    apply(_combat, stage, count) {
      const { echoes } = stage.patch8;
      for (let i = 0; i < count; i++) {
        for (const echo of echoes) echo.percent += 20;
        echoes.push({ effectId: 'echo_amplify', percent: 25 });
      }
    }
  },
  echo_release: {
    name: '残響解放', dropGroup: 'echo', cost: 2, trigger: 'hit',
    description: '蓄えた追撃を即座に放つ。その後、武器攻撃力35%に放った追撃1回につき15%分を加えて攻撃。',
    apply(combat, stage, count) {
      for (let i = 0; i < count; i++) {
        const ratio = (35 + 15 * stage.patch8.echoes.length) / 100;
        releaseAttackEchoes(combat, stage);
        combat.extraAttack(stage, stage.target, 1, ratio, 'echo_release');
      }
    }
  },
  formation_pierce: {
    name: '貫き刃', dropGroup: 'formation', cost: 1, trigger: 'hit',
    description: '主対象を武器攻撃力25%で追撃し、その奥4m以内、攻撃線から左右0.9m以内の最も近い敵を45%で攻撃。',
    apply(combat, stage, count) {
      const rear = formationTargets(combat, stage, 4).find(({ ahead, side }) => ahead > 0 && Math.abs(side) <= LINE_HALF_WIDTH);
      combat.extraAttack(stage, stage.target, count, 0.25, 'formation_pierce');
      if (rear && combat.extraAttack(stage, rear.enemy, count, 0.45, 'formation_pierce')) stage.patch8.formationHits.add(rear.enemy);
    }
  },
  formation_flank: {
    name: '両翼斬', dropGroup: 'formation', cost: 1, trigger: 'hit',
    description: '主対象を武器攻撃力25%で追撃。攻撃線から0.9mより外側かつ主対象の3m以内で、左右それぞれ最も近い敵を35%で攻撃。',
    apply(combat, stage, count) {
      const targets = formationTargets(combat, stage, 3);
      const left = targets.find(({ side }) => side < -LINE_HALF_WIDTH);
      const right = targets.find(({ side }) => side > LINE_HALF_WIDTH);
      combat.extraAttack(stage, stage.target, count, 0.25, 'formation_flank');
      for (const flank of [left, right]) {
        if (flank && combat.extraAttack(stage, flank.enemy, count, 0.35, 'formation_flank')) stage.patch8.formationHits.add(flank.enemy);
      }
    }
  },
  formation_sweep: {
    name: '掃討撃', dropGroup: 'formation', cost: 2, trigger: 'hit',
    description: '主対象を武器攻撃力35%で追撃。同じコンボで貫き刃か両翼斬が命中した4m以内の敵を、近い順に3体まで65%で再攻撃。',
    apply(combat, stage, count) {
      const targets = combat.nearby(stage.target, 4).filter(enemy => (
        stage.patch8.formationHits.has(enemy) && Math.abs(enemy.y - stage.target.y) <= FORMATION_HEIGHT
      )).slice(0, 3);
      combat.extraAttack(stage, stage.target, count, 0.35, 'formation_sweep');
      for (const enemy of targets) combat.extraAttack(stage, enemy, count, 0.65, 'formation_sweep');
    }
  }
};
