import { PATCH8_EFFECTS } from './patch8.js';
import { installPatch8_2 } from './patch8_2.js';
import { distance } from './src/core/math.js';
import { previousAttack } from './src/data/patch8-attack-parts.js';
import { areaVisuals } from './src/render/patch8-aoe-effects.js';

const AREA_COMBO_DROP_GROUP = 'areaCombo';
const LIGHTNING_WAVE_BANDS = 4;

function createAreaPart(id, name, cost, description, fieldDefinition, prepareField) {
  return {
    name, cost, description, dropGroup: AREA_COMBO_DROP_GROUP, area: true, trigger: 'hit', element: fieldDefinition.element,
    apply(combat, session, activationCount) {
      combat.placeFields(session, activationCount, {
        id, layout: 'center', cancelOnInterrupt: true, decorate: areaVisuals[id],
        ...fieldDefinition, ...prepareField?.(combat, session)
      });
    }
  };
}

export const PATCH8_3_EFFECTS = Object.freeze({
  aoe_gravity: createAreaPart('aoe_gravity', '重力の渦', 2,
    '半径2.8mに渦を設置。0.35秒ごとに5回、周囲の敵を中心に最大0.35m引く。このコンボで貫き刃か両翼斬が命中した敵は最大0.75m。ボスと致命中の敵は対象外。', {
      radius: 2.8, interval: 0.35, lifetime: 1.95, color: 0xbb79ff,
      pulse(combat, session, field, targets) {
        for (const enemy of targets) {
          combat.pullTowardField(enemy, field, session.patch8.formationHits.has(enemy) ? 0.75 : 0.35);
        }
      }
    }),
  aoe_preserve: createAreaPart('aoe_preserve', '霜紋の標本', 1,
    '半径2.2mに霜の陣を設置。0.6秒ごとに4回、範囲内の敵が持つ炎印・毒印・破印・拍印の残り時間を8秒に戻す。', {
      radius: 2.2, interval: 0.6, lifetime: 2.58, color: 0x90e6ff,
      pulse(combat, _session, _field, targets) {
        for (const enemy of targets) combat.refreshMarks(enemy);
      }
    }),
  aoe_poison: createAreaPart('aoe_poison', '毒脈の沸点', 1,
    '0.5秒後、半径2.4mの敵ごとに古いコンボ毒3スタックまで、将来のダメージを各8回分その場で与える。毒の総ダメージは同じ。', {
      radius: 2.4, interval: 0.5, lifetime: 0.9, color: 0xa7e353,
      pulse(combat, _session, field, targets) {
        for (const enemy of targets) combat.advancePoisonDamage(enemy, 3, 8, field.id);
      }
    }),
  aoe_echo: createAreaPart('aoe_echo', '鏡響陣', 2,
    '設置時に蓄えていた残響撃を写し、0.55秒後に半径2.6mの全敵へそれぞれ半分の威力で放つ。残響がなければ武器攻撃力20%を1回。', {
      radius: 2.6, interval: 0.55, lifetime: 0.93, color: 0xeea3ef, element: 'magic',
      pulse(combat, session, field, targets) {
        for (const enemy of targets) {
          for (const ratio of field.ratios) combat.extraAttack(session, enemy, 1, ratio, field.id);
        }
      }
    }, (_combat, { patch8 }) => ({ ratios: patch8.echoes.length ? patch8.echoes.map(({ percent }) => percent / 200) : [0.2] })),
  aoe_fissure: createAreaPart('aoe_fissure', '裂砕の輪', 1,
    '0.55秒後、半径2.45mの主対象以外に武器攻撃力25%で攻撃し、体勢値を12削る。設置時に蓄えていた体勢削りを最大16まで加える。', {
      radius: 2.45, interval: 0.55, lifetime: 0.91, color: 0xffae63,
      pulse(combat, session, field, targets) {
        for (const enemy of targets) {
          if (enemy !== session.target) combat.extraAttack(session, enemy, 1, 0.25, field.id, { poise: field.poise });
        }
      }
    }, (_combat, { patch8 }) => ({ poise: 12 + Math.min(16, patch8.poiseDamage) })),
  aoe_wave: createAreaPart('aoe_wave', '雷渡り', 1,
    '0.24秒ごとに4段階で外へ広がる雷の輪。通過した敵に武器攻撃力40%を1回。直前の命中段とR1/R2が異なると最大半径3mから4mに拡大。', {
      radius: 3, interval: 0.24, lifetime: 1.15, color: 0x68b9ff, element: 'lightning',
      pulse(combat, session, field, targets) {
        field.band = (field.band ?? 0) + 1;
        const innerRadius = field.radius * (field.band - 1) / LIGHTNING_WAVE_BANDS;
        const outerRadius = field.radius * field.band / LIGHTNING_WAVE_BANDS;
        const struckEnemies = field.hit ??= new WeakSet();
        for (const enemy of targets) {
          const distanceFromCenter = distance(field, enemy);
          if (distanceFromCenter < innerRadius || distanceFromCenter > outerRadius || struckEnemies.has(enemy)) continue;
          if (combat.extraAttack(session, enemy, 1, 0.4, field.id)) struckEnemies.add(enemy);
        }
      }
    }, (_combat, session) => {
      const previousAttackType = previousAttack(session);
      const changedAttackType = previousAttackType !== null && previousAttackType !== session.attacks[session.strike - 1];
      return { radius: changedAttackType ? 4 : 3 };
    }),
  aoe_barrier: createAreaPart('aoe_barrier', '玻璃の防幕', 1,
    '足元の半径2mに3秒間の防幕を設置。中にいる自分に届く敵の矢やボルトを1回防ぐ。設置時に主対象が拍印を持っていれば2回。', {
      layout: 'player', radius: 2, lifetime: 3, color: 0x91ffcb, blockProjectile: true
    }, (combat, { target }) => ({ charges: combat.markCount(target, 'rhythm') ? 2 : 1 })),
  aoe_prism: createAreaPart('aoe_prism', '虹彩の門', 1,
    '半径2.5mに3秒間の門を設置。中にいる敵への魔法コンボパーツの命中3回まで威力を30%強化。同じ攻撃には門1つ分だけ適用する。', {
      radius: 2.5, lifetime: 3, color: 0xffcf81, charges: 3, spellMultiplier: 1.3
    }),
  aoe_hourglass: createAreaPart('aoe_hourglass', '時留めの砂時計', 1,
    '0.6秒後、半径2.7mに重なる既存の連続波の床を、波1回分だけ延長する。各床につき延長は一度。', {
      radius: 2.7, interval: 0.6, lifetime: 1.13, color: 0xf9d285,
      pulse(combat, _session, field) {
        combat.extendNearbyFields(field);
      }
    }),
  aoe_death_nova: createAreaPart('aoe_death_nova', '星葬の火花', 1,
    '半径2.5mに3.6秒間の陣を設置。中で最初に倒れた敵を起点に、0.3秒以内に半径2.1mへ武器攻撃力75%の爆発を起こす。', {
      radius: 2.5, interval: 0.3, lifetime: 3.6, color: 0xfa807a, element: 'fire',
      onDeath(field, { x, y, z }) {
        field.fallen ??= { x, y, z };
      },
      pulse(combat, session, field) {
        if (!field.fallen || field.detonated) return;
        field.detonated = true;
        field.detonatedAt = field.lastPulse - field.created;
        for (const enemy of combat.nearby(field.fallen, 2.1)) {
          if (Math.abs(enemy.y - field.fallen.y) <= 0.7) combat.extraAttack(session, enemy, 1, 0.75, field.id);
        }
      }
    })
});

export function installPatch8_3(context, options = {}) {
  return installPatch8_2(context, {
    ...options,
    effects: { ...(options.effects ?? PATCH8_EFFECTS), ...PATCH8_3_EFFECTS },
    dropGroups: { ...options.dropGroups, [AREA_COMBO_DROP_GROUP]: '範囲コンボ' }
  });
}
