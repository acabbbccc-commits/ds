import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  BOSS_PATTERNS,
  createErisAttackSchedule,
  createWitchModel,
  sweptDistance
} from '../boss.js';
test('Eris prefixes each ranged pair with constellation or prism and keeps two ranged pairs per melee pair', () => {
  for (const random of [() => 0, () => .999, Math.random]) {
    const schedule = createErisAttackSchedule(random);
    let previous = -1;
    for (let cycle = 0; cycle < 30; cycle++) {
      for (const pool of [[3, 6], [0, 1, 2, 4, 5], [0, 1, 2, 4, 5], [3, 6], [0, 1, 2, 4, 5], [0, 1, 2, 4, 5], [7, 8, 9], [7, 8, 9]]) {
        const attack = schedule.next();
        assert.ok(pool.includes(attack.index));
        assert.notEqual(attack.index, previous);
        previous = attack.index;
      }
    }
  }
});
test('a fast projectile crossing a stationary player is detected between its endpoints', () => {
  assert.equal(sweptDistance(0, 0, -10, 0, 10, 0), 0);
  assert.equal(sweptDistance(0, 2, -10, 0, 10, 0), 2);
  assert.equal(sweptDistance(-12, 0, -10, 0, 10, 0), 2);
  assert.equal(sweptDistance(3, 4, 0, 0, 0, 0), 5);
});
test('boss attack patterns have unique IDs and valid timing for the pattern selector', () => {
  assert.equal(new Set(BOSS_PATTERNS.map(pattern => pattern.id)).size, BOSS_PATTERNS.length);
  for (const pattern of BOSS_PATTERNS) {
    assert.ok(pattern.windup > 0);
    const duration = pattern.duration ?? pattern.windup + pattern.active + pattern.recovery;
    assert.ok(duration > pattern.windup);
    assert.ok(pattern.ar > 0);
    assert.equal(typeof pattern.parryable, 'boolean');
    assert.equal(Object.isFrozen(pattern), true);
  }
});
test('the witch model animates finite transforms through casting, parry, victim and death states', () => {
  const model = createWitchModel({ THREE });
  for (const state of ['idle', 'attack', 'parried', 'victim', 'dead']) {
    for (const time of [0, 0.5, 2]) {
      model.userData.update(time, {
        state,
        time,
        data: { windup: 1 }
      }, { stage: state === 'attack' ? 'cast' : 'idle' });
      model.updateMatrixWorld(true);
      model.traverse(object => assert.ok(object.matrixWorld.elements.every(Number.isFinite), `${ state }/${ time }/${ object.type }`));
    }
  }
  model.traverse(object => {
    object.geometry?.dispose();
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      material?.dispose();
    }
  });
});
