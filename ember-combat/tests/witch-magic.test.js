import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createMagicEmitter } from '../src/combat/magic-emitter.js';
import { BOSS_PATTERNS, BOSS_CONFIG } from '../src/data/witch.js';
import { WITCH_BINDINGS, witchInput } from '../src/core/witch-input.js';

function setup(options = {}) {
  const source = { x: 0, z: 0 }, target = { x: 3, z: 4 };
  let projectiles = [], hazards = [];
  const events = [];
  const fx = {
    bolt: () => new THREE.Group(), telegraph: () => new THREE.Group(),
    mesh: () => new THREE.Group(), burst() {}, ring() {}, portal() {}
  };
  const emitter = createMagicEmitter({
    world: { emit: (...args) => events.push(args) }, fx,
    actor: () => source, target: () => target,
    projectiles: () => projectiles, hazards: () => hazards, ...options
  });
  return { emitter, source, target, events, get projectiles() { return projectiles; }, get hazards() { return hazards; }, reset() { projectiles = []; hazards = []; } };
}

for (const [id, count, sounds] of [['astral',15,5],['lotus',27,3],['frost',35,5],['thunder',0,0],['eclipse',96,3],['spiral',60,6],['prism',24,4]]) {
  test(`shared ${id} emission preserves all volleys and grouped release sounds`, () => {
    const f = setup();
    const cast = { pattern: BOSS_PATTERNS.find(p => p.id === id), time: 10, castWindup: 1, fired: 0, aim: 0 };
    f.emitter.emitPattern(cast);
    assert.equal(f.projectiles.length, count);
    assert.equal(f.events.length, sounds);
    assert.ok(f.events.every(e => e[1] === f.source));
    f.emitter.emitPattern(cast);
    assert.equal(f.projectiles.length, count);
    if (id === 'thunder') {
      assert.equal(f.hazards.length, 12);
      assert.equal(f.hazards.filter(h => h.audible).length, 4);
      assert.deepEqual({ x: f.hazards[0].x, z: f.hazards[0].z }, f.target);
    }
    if (id === 'prism') {
      assert.equal(cast.portalPoints.length, 6);
      for (const p of cast.portalPoints) {
        assert.ok(Math.abs(Math.hypot(p.x, p.z) - 10.4) < 1e-9);
        assert.equal(p.angle, Math.atan2(f.target.x-p.x, f.target.z-p.z));
      }
    }
  });
}

test('enemy phase speed stays with its owner and reset uses the replacement projectile arrays', () => {
  const enemy = setup({ projectileSpeed: () => 1.16, castSpeed: () => 1.17 });
  const player = setup();
  const cast = () => ({ pattern: BOSS_PATTERNS[0], time: 1.35, castWindup: 1, fired: 0 });
  enemy.emitter.emitPattern(cast()); player.emitter.emitPattern(cast());
  assert.equal(enemy.projectiles.length, 6); assert.equal(player.projectiles.length, 3);
  assert.equal(enemy.projectiles[0].speed, 8.3 * 1.16);
  assert.equal(player.projectiles[0].speed, 8.3);
  enemy.reset(); enemy.emitter.emitPattern(cast());
  assert.equal(enemy.projectiles.length, 6);
  assert.equal(player.projectiles.length, 3);
});

test('shared emission respects the projectile limit during extended casts', () => {
  const f = setup();
  for(let i=0;i<10;i++) f.emitter.emitPattern({ pattern: BOSS_PATTERNS[4], time: 10, castWindup: 1, fired: 0 });
  assert.equal(f.projectiles.length, BOSS_CONFIG.projectileLimit);
});

test('witch input preserves plain R1 melee and modified ranged attacks', () => {
  assert.deepEqual(witchInput(new Set(['KeyJ']), null), ['scythe']);
  const pad = { buttons: Array.from({length:16},()=>({pressed:false,value:0})), axes: [] };
  pad.buttons[5].pressed = true;
  assert.deepEqual(witchInput(new Set(), pad), ['scythe']);
  pad.buttons[12].pressed = true;
  assert.deepEqual(witchInput(new Set(), pad), ['astral']);
  assert.equal(new Set(WITCH_BINDINGS.map(b => b.id)).size, 10);
});
