import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CombatWorld } from '../src/combat/world.js';
import { WEAPONS } from '../src/data/weapons.js';
import { CRITICAL_CONTACT_SECONDS, CRITICAL_DURATION_SECONDS } from '../src/data/critical.js';
import { Rig } from '../src/render/rig.js';

const families = {
  straightSword: ['sword', 'balderSideSword', 'silverKnightSword'],
  axe: ['axe'], curvedSword: ['curved'], hammer: ['mace', 'heavyKnightMace'],
  dagger: ['dagger'], spear: ['spear', 'silverKnightSpear'],
  colossalSword: ['greatsword', 'heavyKnightGreatsword'],
  greatsword: ['blackKnightSword'], thrustingSword: ['rapier']
};

function fixture(weapon, kind = 'riposte', twoHand = false) {
  const world = new CombatWorld({ weapon, encounter: 'soldier-solo' });
  const player = world.player;
  const target = world.enemies[0];
  world.aiFrozen = true;
  player.twoHand = twoHand;
  Object.assign(target, { x: 0, y: 0, z: 0, angle: 0, hp: 99999, maxHp: 99999 });
  world.startCritical(player, target, kind);
  return { world, player, target, rig: new Rig(player) };
}

function bladeDirection(rig) {
  rig.root.updateMatrixWorld(true);
  return new THREE.Vector3(0, 0, 1).applyQuaternion(rig.weapon.getWorldQuaternion(new THREE.Quaternion()))
    .applyQuaternion(rig.root.getWorldQuaternion(new THREE.Quaternion()).invert());
}

test('all fourteen weapons select the requested critical family, independently of their ordinary attack category', () => {
  assert.equal(Object.values(families).flat().length, Object.keys(WEAPONS).length);
  for (const [family, weapons] of Object.entries(families)) {
    for (const weapon of weapons) {
      assert.equal(WEAPONS[weapon].criticalMotion, family, weapon);
      const { player, target, rig } = fixture(weapon);
      assert.equal(player.data.criticalMotion, family);
      assert.equal(target.data.criticalMotion, family);
      assert.ok(Math.abs(Math.hypot(player.x - target.x, player.z - target.z) - WEAPONS[weapon].criticalSpacing) < 1e-8);
      rig.dispose();
    }
  }
});

test('nine critical families have distinct full-body trajectories for both front and rear executions', () => {
  for (const kind of ['riposte', 'backstab']) {
    const trajectories = new Set();
    for (const weapons of Object.values(families)) {
      const { player, rig } = fixture(weapons[0], kind);
      const samples = [];
      for (const time of [0.3, 0.6, CRITICAL_CONTACT_SECONDS, 1.05, 1.45, 1.8]) {
        player.time = time;
        rig.update(0, time);
        samples.push([...bladeDirection(rig).toArray(), ...rig.rArm.quaternion.toArray(), rig.spine.rotation.y, rig.body.position.z].map(x => x.toFixed(3)));
      }
      trajectories.add(JSON.stringify(samples));
      rig.dispose();
    }
    assert.equal(trajectories.size, 9, kind);
  }
});

test('heavy weapons lift above the head before impact while thrusting weapons keep the point on the target', () => {
  for (const weapon of ['axe', 'mace', 'heavyKnightMace', 'greatsword', 'heavyKnightGreatsword']) {
    const { player, rig } = fixture(weapon);
    player.time = weapon === 'greatsword' || weapon === 'heavyKnightGreatsword' ? 0.67 : 0.68;
    rig.update(0, 0);
    assert.ok(bladeDirection(rig).y > 0.9, `${weapon}: overhead windup`);
    player.time = CRITICAL_CONTACT_SECONDS;
    rig.update(0, 0);
    assert.ok(bladeDirection(rig).y < -0.15, `${weapon}: descending blow`);
    rig.dispose();
  }
  for (const weapon of ['sword', 'dagger', 'spear', 'rapier', 'silverKnightSpear']) {
    const { player, rig } = fixture(weapon);
    player.time = CRITICAL_CONTACT_SECONDS;
    rig.update(0, 0);
    assert.ok(bladeDirection(rig).z > 0.98, `${weapon}: forward point`);
    rig.dispose();
  }
});

test('every critical stays finite, keeps fixed arm lengths and two-handed grips, and clears its pose on recovery', () => {
  for (const weapon of Object.keys(WEAPONS)) {
    for (const kind of ['riposte', 'backstab']) {
      for (const twoHand of [false, true]) {
        const { world, player, rig } = fixture(weapon, kind, twoHand);
        for (let time = 0; time <= CRITICAL_DURATION_SECONDS; time += 0.025) {
          player.time = time;
          rig.update(0, time);
          rig.root.updateMatrixWorld(true);
          rig.root.traverse(object => assert.ok(object.matrixWorld.elements.every(Number.isFinite), `${weapon}/${kind}/${twoHand}/${time}`));
          for (const side of ['r', 'l']) {
            const shoulder = rig[`${side}Arm`].getWorldPosition(new THREE.Vector3());
            const elbow = rig[`${side}Elbow`].getWorldPosition(new THREE.Vector3());
            const hand = rig[`${side}Hand`].getWorldPosition(new THREE.Vector3());
            assert.ok(Math.abs(shoulder.distanceTo(elbow) - 0.35) < 1e-7);
            assert.ok(Math.abs(hand.distanceTo(elbow) - 0.3) < 1e-7);
          }
          if (twoHand) {
            const grip = rig.weapon.localToWorld(new THREE.Vector3(...WEAPONS[weapon].grip.offhand));
            assert.ok(rig.lHand.getWorldPosition(new THREE.Vector3()).distanceTo(grip) < 1e-6, `${weapon}/${kind}: left grip`);
            assert.equal(rig.shield.parent, rig.shieldBack);
          }
        }
        world.setState(player, 'idle');
        rig.update(0, 0);
        const cleanRig = new Rig(player);
        cleanRig.update(0, 0);
        for (const joint of ['body', 'spine', 'rArm', 'lArm', 'weapon']) {
          assert.ok(rig[joint].position.distanceTo(cleanRig[joint].position) < 1e-8, `${weapon}: ${joint} position reset`);
          assert.ok(rig[joint].quaternion.angleTo(cleanRig[joint].quaternion) < 1e-7, `${weapon}: ${joint} rotation reset`);
        }
        cleanRig.dispose();
        rig.dispose();
      }
    }
  }
});

test('each weapon deals exactly one critical hit after its contact boundary in both executions and grips', () => {
  for (const weapon of Object.keys(WEAPONS)) {
    for (const kind of ['riposte', 'backstab']) {
      for (const twoHand of [false, true]) {
        const { world, player, target, rig } = fixture(weapon, kind, twoHand);
        world.updateActor(player, CRITICAL_CONTACT_SECONDS);
        assert.equal(target.hp, target.maxHp, `${weapon}: no premature damage`);
        world.updateActor(player, 1 / 120);
        assert.ok(target.hp < target.maxHp, `${weapon}: contact damage`);
        world.updateActor(player, 0.75);
        world.updateActor(player, 0.75);
        assert.equal(world.drainEvents().filter(event => event.type === 'hit' && event.critical).length, 1, `${weapon}/${kind}/${twoHand}`);
        assert.equal(player.state, 'idle');
        rig.dispose();
      }
    }
  }
});

test('long spear riposte assistance stages inside the arena and delays contact until approach completes', () => {
  const world = new CombatWorld({ weapon: 'silverKnightSpear', encounter: 'soldier-solo' });
  const player = world.player;
  const target = world.enemies[0];
  Object.assign(target, { x: 11, z: 11, angle: Math.PI / 4, hp: 99999, maxHp: 99999 });
  Object.assign(player, { x: -5, z: -5, angle: 0 });
  world.setState(target, 'parried', 3, { parriedBy: player.id });
  world.startCritical(player, target, 'riposte');
  const session = world.riposteState.active;
  assert.ok(Math.abs(session.to.x) < 11.5 && Math.abs(session.to.z) < 11.5);
  world.updateActor(player, session.approach);
  assert.ok(Math.abs(player.time) < 1e-8);
  assert.equal(target.hp, target.maxHp);
  assert.ok(Math.abs(Math.hypot(player.x - target.x, player.z - target.z) - WEAPONS.silverKnightSpear.criticalSpacing) < 1e-8);
});
