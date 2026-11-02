import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CombatWorld } from '../src/combat/world.js';
import { Rig } from '../src/render/rig.js';
import { KNIGHT_ATTACKS } from '../src/data/knights.js';
import {
  attackFrame,
  attackSweep
} from '../src/combat/attack-motion.js';

function fixture(type, id) {
  const w = new CombatWorld({
    mode: 'knight',
    knightVariant: type
  });
  const a = w.enemies[0];
  a.x = a.z = 0;
  a.angle = 0;
  w.startKnightAttack(a, id);
  const rig = new Rig(a);
  return {
    w,
    a,
    rig
  };
}

function pose(f, t) {
  f.a.time = t;
  f.rig.update(0, t);
  f.rig.root.updateMatrixWorld(true);
  return new THREE.Vector3(0, 0, 1).applyQuaternion(f.rig.weapon.getWorldQuaternion(new THREE.Quaternion()));
}
test('silver right swing visibly travels from the shield side to the sword-arm side', () => {
  for (const type of ['silverSword', 'silverGreatbow']) {
    const f = fixture(type, 'rightSlash');
    const d = f.a.data;
    assert.ok(pose(f, d.windup).x > 0.5);
    assert.ok(pose(f, d.windup + d.active - 0.001).x < -0.5);
    f.rig.dispose();
  }
});
test('every knight slash uses the same visible horizontal sweep as its collision trajectory', () => {
  for (const [type, moves] of Object.entries(KNIGHT_ATTACKS)) {
    for (const [id, m] of Object.entries(moves)) {
      const f = fixture(type, id);
      for (const window of f.a.data.windows || [f.a.data]) {
        if (window.motion === 'slash') {
          for (const progress of [0.05, 0.25, 0.5, 0.75, 0.95]) {
            const t = window.windup + window.active * progress;
            const dir = pose(f, t);
            const expected = attackSweep(attackFrame(f.a.data, t), t);
            assert.ok(Math.abs(Math.atan2(Math.sin(Math.atan2(dir.x, dir.z) - expected), Math.cos(Math.atan2(dir.x, dir.z) - expected))) < 0.00001, `${ type }/${ id }/${ progress }`);
          }
        }
      }
      f.rig.dispose();
    }
  }
});
test('spear spin includes a full pelvis turn and alternating leg articulation', () => {
  const f = fixture('silverSpear', 'spin');
  const d = f.a.data;
  pose(f, d.windup);
  const before = f.rig.body.rotation.y;
  pose(f, d.windup + d.active);
  assert.ok(Math.abs(f.rig.body.rotation.y - before) > 5.5);
  pose(f, d.windup + d.active * 0.25);
  assert.ok(Math.abs(f.rig.rLeg.rotation.x - f.rig.lLeg.rotation.x) > 0.3);
  f.rig.dispose();
});
test('crossbow visibly unloads, cocks and seats its bolt during reload', () => {
  const f = fixture('balderCrossbow', 'shot');
  const d = f.a.data;
  pose(f, d.windup + 0.25);
  assert.equal(f.rig.crossbowBolt.visible, false);
  const first = f.rig.lHand.getWorldPosition(new THREE.Vector3());
  pose(f, d.duration - 0.08);
  assert.equal(f.rig.crossbowBolt.visible, true);
  assert.ok(first.distanceTo(f.rig.lHand.getWorldPosition(new THREE.Vector3())) > 0.1);
  f.rig.dispose();
});
test('bow stow and sword draw have intermediate transforms and restore full weapon scale', () => {
  const f = fixture('silverGreatbow', 'switchMelee');
  const d = f.a.data;
  pose(f, d.windup * 0.5);
  const from = f.rig.knightRanged.position.clone();
  pose(f, d.windup + d.recovery * 0.5);
  assert.ok(f.rig.knightMelee.scale.x > 0 && f.rig.knightMelee.scale.x < 1);
  assert.ok(from.distanceTo(f.rig.knightRanged.position) > 0.1);
  f.w.setState(f.a, 'idle');
  f.a.ranged = false;
  pose(f, 0);
  assert.equal(f.rig.knightMelee.scale.x, 1);
  f.rig.dispose();
});
test('every attack remains finite exactly at preparation/contact/recovery boundaries, including zero-active switches', () => {
  for (const [type, moves] of Object.entries(KNIGHT_ATTACKS)) {
    for (const id of Object.keys(moves)) {
      const f = fixture(type, id);
      for (const d of f.a.data.windows || [f.a.data]) {
        for (const t of [
            d.poseStart || 0,
            d.windup,
            d.windup + d.active,
            f.a.duration
          ]) {
          pose(f, t);
          f.rig.root.traverse(o => assert.ok(o.matrixWorld.elements.every(Number.isFinite), `${ type }/${ id } at ${ t }: ${ o.name }`));
        }
      }
      f.rig.dispose();
    }
  }
});
