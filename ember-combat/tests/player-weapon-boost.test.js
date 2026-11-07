import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CombatWorld } from '../src/combat/world.js';
import {
  attackFrame,
  attackRoot,
  attackSweep
} from '../src/combat/attack-motion.js';
import {
  MOVES,
  HOLLOW_CROSSBOW_ATTACKS,
  ENEMY_ACTIONS,
  instantiateMove
} from '../src/data/moves.js';
import {
  WEAPONS,
  LEGACY_WEAPON_IDS
} from '../src/data/weapons.js';
import { BLACK_KNIGHT_ATTACKS } from '../src/data/black-knight.js';
import { KNIGHT_ATTACKS } from '../src/data/knights.js';
import { weaponAttack } from '../src/data/weapon-upgrades.js';
import { damage } from '../src/data/combat.js';
import { Rig } from '../src/render/rig.js';
const weapons = [
  'blackKnightSword',
  'balderSideSword',
  'rapier',
  'heavyKnightMace',
  'heavyKnightGreatsword',
  'silverKnightSword',
  'silverKnightSpear'
];
const inputs = ['light', 'lightHold', 'heavy', 'heavyHold'];
const near = (actual, expected, label) => assert.ok(Math.abs(actual - expected) < 1e-8, `${ label }: ${ actual } != ${ expected }`);

function moveFor(weapon, input, twoHand) {
  const mapping = WEAPONS[weapon].inputMapping;
  return input === 'light' && twoHand && mapping.twoLight || mapping[input] || mapping[input.replace('Hold', '')];
}
for (const weapon of weapons) {
  for (const twoHand of [false, true]) {
    for (const input of inputs) {
      test(`${ weapon } ${ twoHand ? 'two' : 'one' } ${ input }: quarter timing and official power on every hit`, () => {
        const w = new CombatWorld({ weapon });
        const a = w.player;
        const id = moveFor(weapon, input, twoHand);
        const source = MOVES[id];
        w.enemies = [];
        a.twoHand = twoHand;
        a.stamina = 1000;
        a.weaponLevels = { [weapon]: 5 };
        assert.equal(w.startMove(a, id), true);
        const d = a.data;
        near(a.duration, source.duration / 4, 'attack duration');
        const halfPower = weapon === 'blackKnightSword' && id === 'blackKnight.combo';
        assert.equal(d.cost, source.player.cost * (halfPower ? 1 : 2));
        near(d.ar, weaponAttack(weapon, 5) * (source.twoHanded ? 1.4 : 1) * (twoHand ? 1.08 : 1) * (halfPower ? 0.5 : 1), 'attack power');
        const stages = source.sequence || [source];
        const windows = d.windows || [d];
        assert.equal(windows.length, stages.length);
        for (let i = 0; i < stages.length; i++) {
          const stage = stages[i];
          const window = windows[i];
          const start = stage.start || 0;
          near(window.windup, (start + stage.windup) / 4, 'hit windup');
          near(window.active, stage.active / 4, 'hit active');
          near(window.recovery, stage.recovery / 4, 'hit recovery');
          near(window.poseStart || 0, start / 4, 'hit preparation');
          assert.equal(window.ar, d.ar);
          assert.equal(window.range, stage.range ?? source.range);
          assert.equal(window.lunge, stage.lunge);
          assert.notEqual(window.hit, source.hit);
          if (i) {
            assert.notEqual(window.hit, windows[i - 1].hit);
          }
          assert.equal(attackFrame(d, window.windup + window.active / 2), window);
        }
        w.updateActor(a, d.duration - 1e-7);
        assert.equal(a.state, 'attack');
        w.updateActor(a, 2e-7);
        assert.equal(a.state, 'idle');
      });
    }
  }
}
for (const weapon of weapons) {
  test(`${ weapon }: movement and joint poses follow the complete motion at 4x speed`, () => {
    for (const twoHand of [false, true]) {
      for (const id of new Set(inputs.map(input => moveFor(weapon, input, twoHand)))) {
        const w = new CombatWorld({ weapon });
        const a = w.player;
        const source = MOVES[id];
        a.twoHand = twoHand;
        a.stamina = 1000;
        w.startMove(a, id);
        const baseline = instantiateMove({
          ...source,
          player: {
            ...source.player,
            speedMultiplier: 1
          }
        }, a);
        const original = {
          ...a,
          data: baseline,
          duration: source.duration
        };
        const fastRig = new Rig(a);
        const originalRig = new Rig(original);
        try {
          for (const stage of baseline.windows || [baseline]) {
            for (const time of [
                (stage.poseStart || 0) + (stage.windup - (stage.poseStart || 0)) * 0.45,
                stage.windup + stage.active * 0.5,
                stage.windup + stage.active + stage.recovery * 0.5
              ]) {
              a.time = time / 4;
              original.time = time;
              near(attackRoot(a.data, a.time), attackRoot(baseline, time), 'root movement');
              near(attackSweep(attackFrame(a.data, a.time), a.time), attackSweep(attackFrame(baseline, time), time), 'weapon sweep');
              fastRig.update(0, 0);
              originalRig.update(0, 0);
              for (const key of [
                  'body',
                  'spine',
                  'rArm',
                  'lArm',
                  'rElbow',
                  'lElbow',
                  'rLeg',
                  'lLeg',
                  'rKnee',
                  'lKnee',
                  'weapon',
                  'shield'
                ]) {
                for (const field of ['position', 'quaternion']) {
                  fastRig[key][field].toArray().forEach((value, i) => near(value, originalRig[key][field].toArray()[i], `${ id } ${ key }.${ field }`));
                }
              }
            }
          }
        } finally {
          fastRig.dispose();
          originalRig.dispose();
        }
      }
    }
  });
}
test('accelerated combos land every hit once with official AR at 120Hz', () => {
  for (const weapon of weapons) {
    for (const id of new Set(Object.values(WEAPONS[weapon].inputMapping))) {
      const w = new CombatWorld({ weapon });
      const a = w.player;
      const target = w.enemies[0];
      const source = MOVES[id];
      w.enemies = [target];
      w.aiFrozen = true;
      a.x = a.z = 0;
      a.angle = 0;
      a.twoHand = !!source.twoHanded;
      a.stamina = 1000;
      target.hp = target.maxHp = 1000000;
      target.poise = target.maxPoise = 1000000;
      target.guard = false;
      w.startMove(a, id);
      const d = a.data;
      const dt = 1 / 120;
      for (let tick = 0; tick < Math.ceil(d.duration / dt) + 2; tick++) {
        if (a.state !== 'attack') {
          break;
        }
        const next = a.time + dt;
        const frame = attackFrame(d, next);
        const arc = frame.motion === 'slash' ? attackSweep(frame, next) : 0;
        const root = attackRoot(d, next) - attackRoot(d, a.time);
        target.x = a.x + Math.sin(a.angle) * root + Math.sin(a.angle + arc) * 1.2;
        target.z = a.z + Math.cos(a.angle) * root + Math.cos(a.angle + arc) * 1.2;
        w.updateActor(a, dt);
      }
      const hits = w.events.filter(e => e.type === 'hit');
      assert.equal(hits.length, source.sequence?.length || 1, id);
      const expectedAR = WEAPONS[weapon].ar * (source.twoHanded ? 1.4 : 1) * (a.twoHand ? 1.08 : 1) * (weapon === 'blackKnightSword' && id === 'blackKnight.combo' ? 0.5 : 1);
      for (const hit of hits) {
        assert.equal(hit.damage, Math.round(damage(expectedAR, target.defense)), id);
      }
    }
  }
});
test('every enemy attack keeps its authored timing, power and movement', () => {
  for (const [type, actions] of Object.entries(ENEMY_ACTIONS)) {
    for (const [name, id] of Object.entries(actions)) {
      const w = new CombatWorld({ encounter: type });
      const a = w.enemies[0];
      const source = (type === 'hollowCrossbow' ? HOLLOW_CROSSBOW_ATTACKS : type === 'blackKnight' ? BLACK_KNIGHT_ATTACKS : KNIGHT_ATTACKS[type])[name];
      assert.equal(w.startMove(a, id), true);
      const d = a.data;
      const timeScale = type === 'balderRapier' ? 2 : 1;
      for (const key of ['windup', 'active', 'recovery', 'duration', 'ar', 'lunge', 'approach']) {
        assert.equal(d[key], ['windup', 'active', 'recovery', 'duration'].includes(key) ? source[key] * timeScale : source[key], `${ type }.${ name }.${ key }`);
      }
      assert.equal(d.playbackRate, type === 'balderRapier' ? 0.5 : undefined);
      for (let i = 0; i < (source.sequence?.length || 0); i++) {
        const stage = source.sequence[i];
        const window = d.windows[i];
        assert.equal(window.windup, (stage.start + stage.windup) * timeScale);
        assert.equal(window.active, stage.active * timeScale);
        assert.equal(window.recovery, stage.recovery * timeScale);
        assert.equal(window.poseStart, stage.start * timeScale);
        assert.equal(window.lunge, stage.lunge);
        assert.equal(window.ar, stage.ar ?? source.powers?.[i] ?? source.ar);
      }
    }
  }
});
test('legacy player attacks and unmapped shared moves keep their timing and power', () => {
  for (const weapon of [
      ...LEGACY_WEAPON_IDS,
      ...weapons
    ]) {
    const w = new CombatWorld({ weapon });
    const a = w.player;
    const mapping = WEAPONS[weapon].inputMapping;
    for (const id of WEAPONS[weapon].moveIds) {
      if (mapping !== 'legacy' && Object.values(mapping).includes(id)) {
        continue;
      }
      const source = MOVES[id];
      const data = instantiateMove(source, a);
      assert.equal(data.duration, source.duration, id);
      assert.equal(data.ar, source.player ? WEAPONS[weapon].ar * (source.twoHanded ? 1.4 : 1) : source.ar, id);
    }
  }
});
