import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CombatWorld } from '../src/combat/world.js';
import { Rig } from '../src/render/rig.js';

function direction(rig) {
  rig.root.updateMatrixWorld(true);
  return new THREE.Vector3(0, 0, 1).applyQuaternion(rig.weapon.getWorldQuaternion(new THREE.Quaternion())).applyQuaternion(rig.root.quaternion.clone().invert());
}
test('spear and dagger point forward during the thrust, independent of arm rotation', () => {
  for (const weapon of ['spear', 'dagger']) {
    const w = new CombatWorld({ weapon });
    const p = w.player;
    w.startAttack(p);
    p.time = p.data.windup + p.data.active * 0.5;
    const rig = new Rig(p);
    rig.update(0.016, 1);
    const d = direction(rig);
    assert.ok(d.z > 0.99, `${ weapon }: ${ d.toArray() }`);
    assert.ok(Math.abs(d.y) < 0.03);
  }
});
test('jump attack blade passes forward and then points downward', () => {
  const w = new CombatWorld();
  const p = w.player;
  w.startAttack(p, 'jump');
  const rig = new Rig(p);
  p.time = p.data.windup + p.data.active * 0.5;
  rig.update(0.016, 1);
  assert.ok(direction(rig).z > 0.99);
  p.time = p.data.windup + p.data.active * 0.95;
  rig.update(0.016, 1);
  assert.ok(direction(rig).y < -0.9);
});
test('two-handed offhand IK and roll poses have finite joint transforms', () => {
  const w = new CombatWorld();
  const p = w.player;
  p.twoHand = true;
  w.startAttack(p);
  const rig = new Rig(p);
  for (let time = 0; time < p.duration; time += 0.03) {
    p.time = time;
    rig.update(0.03, time);
    for (const joint of [
        rig.lArm,
        rig.rArm,
        rig.lElbow,
        rig.weapon
      ]) {
      assert.ok(joint.quaternion.toArray().every(Number.isFinite));
    }
  }
});

function actorPoint(rig, object, point = new THREE.Vector3()) {
  rig.root.updateMatrixWorld(true);
  return rig.root.worldToLocal(object.localToWorld(point.clone()));
}

function shieldAxis(rig, axis) {
  rig.root.updateMatrixWorld(true);
  return axis.clone().applyQuaternion(rig.shield.getWorldQuaternion(new THREE.Quaternion())).applyQuaternion(rig.root.getWorldQuaternion(new THREE.Quaternion()).invert());
}

function assertShieldGuard(rig) {
  const normal = shieldAxis(rig, new THREE.Vector3(0, 0, 1));
  const up = shieldAxis(rig, new THREE.Vector3(0, 1, 0));
  assert.ok(normal.z > 0.94, `shield must face the opponent: ${ normal.toArray() }`);
  assert.ok(up.y > 0.95, `shield must stay upright: ${ up.toArray() }`);
  const hand = actorPoint(rig, rig.lHand);
  const elbow = actorPoint(rig, rig.lElbow);
  assert.ok(hand.z > elbow.z && elbow.x > hand.x, 'forearm must reach forward and across the chest');
  const chest = actorPoint(rig, rig.spine, new THREE.Vector3(0, 0.19, 0));
  assert.ok(Math.abs(hand.y - chest.y) < 0.2, 'grip must stay at chest height while the torso leans');
  const grip = actorPoint(rig, rig.shield, new THREE.Vector3(-0.06, -0.09, -0.1));
  assert.ok(hand.distanceTo(grip) < 0.04, 'hand must remain against the rear grip');
  for (const x of [-0.29, 0.29]) {
    for (const y of [-0.08, 0.35]) {
      assert.ok(actorPoint(rig, rig.shield, new THREE.Vector3(x, y, 0)).z > 0.3, 'shield must clear the front of the torso');
    }
  }
}
test('all shields guard upright in front of the chest at any facing and guard-walk phase', () => {
  for (const shield of ['kite', 'cracked', 'tower']) {
    for (const angle of [
        0,
        Math.PI / 2,
        Math.PI,
        -1.1
      ]) {
      const p = new CombatWorld({ shield }).player;
      p.guard = true;
      p.state = 'guard';
      p.angle = angle;
      p.speed = 1.5;
      const rig = new Rig(p);
      for (let phase = 0; phase < Math.PI * 2; phase += 0.5) {
        p.walkPhase = phase;
        rig.update(1 / 60, phase);
        assertShieldGuard(rig);
      }
    }
  }
});
test('block recoil retracts the shield without tipping it flat or detaching the grip', () => {
  const p = new CombatWorld().player;
  p.guard = true;
  p.state = 'guard';
  const rig = new Rig(p);
  rig.update(1 / 60, 1);
  const raised = actorPoint(rig, rig.shield);
  for (const recoil of [0.25, 0.18, 0.09, 0]) {
    p.blockRecoil = recoil;
    rig.update(1 / 60, 1);
    assertShieldGuard(rig);
    if (recoil > 0) {
      assert.ok(actorPoint(rig, rig.shield).z < raised.z);
    }
  }
});
test('spear shield-poke keeps the shield facing forward throughout the thrust', () => {
  const w = new CombatWorld({ weapon: 'spear' });
  const p = w.player;
  p.guard = true;
  w.startAttack(p);
  assert.ok(p.data.shieldPoke);
  const rig = new Rig(p);
  for (let time = 0; time < p.duration; time += 0.03) {
    p.time = time;
    rig.update(0.03, time);
    assertShieldGuard(rig);
  }
});
test('enemy shields use the same guard grip and two-handed stowing resets shield orientation', () => {
  const w = new CombatWorld();
  const enemy = w.enemies[0];
  enemy.guard = true;
  enemy.state = 'guard';
  const enemyRig = new Rig(enemy);
  enemyRig.update(1 / 60, 1);
  assertShieldGuard(enemyRig);
  const p = w.player;
  p.guard = true;
  p.state = 'guard';
  const rig = new Rig(p);
  rig.update(1 / 60, 1);
  p.twoHand = true;
  rig.update(1 / 60, 1);
  assert.equal(rig.shield.parent, rig.shieldBack);
  assert.ok(Math.abs(rig.shield.rotation.x) < 1e-8 && Math.abs(rig.shield.rotation.z) < 1e-8, 'guard tilt must not leak onto the back');
  p.twoHand = false;
  rig.update(1 / 60, 1);
  assert.equal(rig.shield.parent, rig.lHand);
  assertShieldGuard(rig);
});
