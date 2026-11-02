import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CombatWorld, actor } from '../src/combat/world.js';
import { Progression } from '../src/core/progression.js';
import { equipmentStats } from '../src/data/equipment.js';
import { PARRY } from '../src/data/combat.js';
import { installMethodLayer } from '../src/core/method-layers.js';
import { installParryRiposteAssist } from '../src/patches/parry-riposte-assist.js';

const STEP = 1 / 120;
function advance(world, seconds) {
  for (let tick = 0; tick < Math.round(seconds / STEP); tick++) world.step(STEP);
}
function fixture() {
  const world = new CombatWorld({ weapon: 'blackKnightSword' });
  world.enemies = [];
  world.aiFrozen = true;
  return world;
}
for (const detachAt of [0, 1]) {
  test(`removing assistance at ${detachAt}s preserves the stun deadline and immediate recovery`, () => {
    const world = fixture();
    const remove = installParryRiposteAssist(world);
    world.player.stamina = 28;
    if (detachAt === 0) remove();
    world.spend(world.player, 0);
    if (detachAt) {
      advance(world, detachAt);
      const before = world.player.stunRemaining;
      remove();
      assert.equal(world.player.stunRemaining, before);
    }
    advance(world, 4 - detachAt);
    assert.equal(world.player.stunRemaining, 0);
    assert.ok(Math.abs(world.player.stamina - 73) < 1e-8);
    assert.equal(world.events.filter(event => event.type === 'stunStarted').length, 1);
    assert.equal(world.events.filter(event => event.type === 'stunEnded').length, 1);
    assert.equal(world.startMove(world.player, 'blackKnight.combo'), true);
    assert.equal(world.player.state, 'attack');
  });
}
test('assistance removal preserves a later boss-style step layer and never resurrects assistance', () => {
  const world = fixture();
  const original = world.step;
  const removeAssist = installParryRiposteAssist(world);
  let bossUpdates = 0;
  const removeBoss = installMethodLayer(world, 'step', next => function (...args) {
    bossUpdates++;
    return next.apply(this, args);
  });
  const bossStep = world.step;
  removeAssist();
  assert.equal(world.step, bossStep);
  world.player.stamina = 28;
  world.hitstop = 10;
  advance(world, 4);
  assert.equal(bossUpdates, 480);
  assert.equal(world.player.stunRemaining, 0);
  assert.ok(Math.abs(world.player.stamina - 73) < 1e-8);
  removeBoss();
  assert.equal(world.step, original);
  assert.equal(Object.hasOwn(world, 'step'), false);
  const removeAgain = installParryRiposteAssist(world);
  const newStep = world.step;
  removeAssist();
  assert.equal(world.step, newStep);
  removeAgain();
  assert.equal(world.step, original);
});
test('removing the upper method layer first preserves the lower layer and exact own descriptors', () => {
  const target = {};
  const original = function (value) { return value; };
  Object.defineProperty(target, 'method', { value: original, configurable: true, writable: true, enumerable: false });
  const descriptor = Object.getOwnPropertyDescriptor(target, 'method');
  const lower = installMethodLayer(target, 'method', next => function (value) { return next.call(this, value) + 1; });
  const upper = installMethodLayer(target, 'method', next => function (value) { return next.call(this, value) * 2; });
  assert.equal(target.method(2), 6);
  upper();
  assert.equal(target.method(2), 3);
  lower();
  upper();
  assert.deepEqual(Object.getOwnPropertyDescriptor(target, 'method'), descriptor);
});
test('removing assistance during a stunned riposte completes one critical and keeps the stun clock', () => {
  const world = fixture();
  const remove = installParryRiposteAssist(world);
  const player = world.player;
  const target = actor('hollow', 0, 1, { angle: Math.PI, hp: 9999, maxHp: 9999 });
  Object.assign(player, { x: 0, z: 0, angle: 0, stamina: 0 });
  world.enemies = [target];
  assert.equal(world.startParry(player), true);
  world.updateActor(player, PARRY.start + STEP);
  assert.equal(world.hit(target, player, { ar: 95, poise: 20, kind: 'light', bleed: 0 }), true);
  world.hitstop = 0;
  world.queue('light', { x: 0, z: 0 });
  for (let tick = 0; tick < 120 && player.state !== 'critical'; tick++) world.step(STEP);
  assert.equal(player.state, 'critical');
  const remaining = player.stunRemaining;
  remove();
  assert.equal(player.stunRemaining, remaining);
  advance(world, 4);
  assert.equal(player.state, 'idle');
  assert.equal(player.stunRemaining, 0);
  assert.equal(world.events.filter(event => event.type === 'hit' && event.critical).length, 1);
});
test('standard rules match growth and equipment displays and reset independently in each world', () => {
  const progression = new Progression();
  for (const points of [0, 13]) {
    progression.data.attributes.endurance = points;
    for (const ring of ['none', 'favor']) {
      progression.data.ring = ring;
      const world = new CombatWorld({ progression });
      const expected = equipmentStats(progression.stats(), progression.data.armor, ring).maxStamina;
      assert.equal(world.player.maxStamina, expected);
      assert.equal(expected, Math.round((140 + points * 5) * (ring === 'favor' ? 1.2 : 1)));
    }
  }
  const first = fixture();
  const second = fixture();
  first.player.stamina = 28;
  first.step(STEP);
  assert.ok(first.player.stunRemaining > 0);
  assert.equal(second.player.stunRemaining, 0);
  first.reset();
  assert.equal(first.player.stunRemaining, 0);
  assert.equal(first.player.stamina, 140);
});
test('initial Black Knight R1 is interrupted before its fourth contact by the official stun threshold', () => {
  const world = fixture();
  const player = world.player;
  assert.equal(world.startMove(player, 'blackKnight.combo'), true);
  const data = player.data;
  for (let index = 1; index < 4; index++) world.updateActor(player, data.windows[index].poseStart - player.time);
  assert.equal(player.stamina, 0);
  assert.equal(player.state, 'idle');
  assert.equal(player.stunRemaining, 3);
  assert.equal(data.windows[3].swung, false);
});
