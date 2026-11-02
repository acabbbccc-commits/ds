import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CombatWorld,
  actor
} from '../src/combat/world.js';
import { ITEMS } from '../src/data/combat.js';

function isolatedWorld() {
  const world = new CombatWorld();
  world.aiFrozen = true;
  world.enemies = [];
  return world;
}
test('poison buildup is decayed before the threshold and then damages on the triggering tick', () => {
  const world = isolatedWorld();
  const player = world.player;
  player.poisonBuild = 100.1;
  world.updateActor(player, 0.1);
  assert.equal(player.poison || 0, 0);
  assert.equal(player.hp, player.maxHp);
  player.poisonBuild = 100.2;
  world.updateActor(player, 0.1);
  assert.equal(player.poisonBuild, 0);
  assert.equal(player.poison, 44.9);
  assert.ok(Math.abs(player.hp - (player.maxHp - 0.3)) < 1e-9);
  assert.equal(world.drainEvents().filter(event => event.type === 'status').length, 1);
});
test('poise restoration and iron-flesh expiration restore the original maximum in the same tick', () => {
  const world = isolatedWorld();
  const player = world.player;
  Object.assign(player, {
    basePoise: 21,
    maxPoise: 121,
    poise: 0,
    poiseTimer: 0.05,
    ironTimer: 0.05
  });
  world.updateActor(player, 0.1);
  assert.equal(player.maxPoise, 21);
  assert.equal(player.poise, 21);
  assert.equal(Object.hasOwn(player, 'basePoise'), false);
});
test('lethal poison finishes the battle once and blocks subsequent curse and bleed damage', () => {
  const world = isolatedWorld();
  const player = world.player;
  Object.assign(player, {
    hp: 1,
    poison: 10,
    curseBuild: 100,
    bleed: 110
  });
  world.drainEvents();
  world.updateActor(player, 1);
  world.updateActor(player, 1);
  const events = world.drainEvents();
  assert.equal(player.hp, 0);
  assert.equal(world.outcome, 'defeat');
  assert.equal(events.filter(event => event.type === 'death').length, 1);
  assert.equal(events.filter(event => event.type === 'defeat').length, 1);
  assert.equal(events.filter(event => event.type === 'curse' || event.type === 'bleed').length, 0);
});
test('healing waits past its contact boundary and applies exactly once', () => {
  const world = isolatedWorld();
  const player = world.player;
  player.hp = 100;
  world.heal(player);
  world.updateActor(player, 0.565);
  assert.equal(player.hp, 100);
  world.updateActor(player, 0.000001);
  assert.equal(player.hp, 400);
  world.updateActor(player, 1);
  assert.equal(player.hp, 400);
  assert.equal(player.state, 'idle');
  assert.equal(world.drainEvents().filter(event => event.type === 'heal').length, 1);
});
test('a kick resolves guard break past its contact boundary and cannot hit twice', () => {
  const world = isolatedWorld();
  const player = world.player;
  const target = actor('soldier', 0, 1, { guard: true });
  Object.assign(player, {
    x: 0,
    z: 0,
    angle: 0
  });
  world.enemies = [target];
  world.kick(player);
  world.updateActor(player, 0.28);
  assert.equal(target.state, 'idle');
  world.updateActor(player, 0.000001);
  assert.equal(target.state, 'guardbreak');
  world.updateActor(player, 0.1);
  assert.equal(world.drainEvents().filter(event => event.type === 'guardbreak').length, 1);
});
for (const itemId of ['fire', 'magic']) {
  test(`${ itemId } consumption waits past its contact boundary and applies once`, () => {
    const world = isolatedWorld();
    const player = world.player;
    world.itemIndex = ITEMS.findIndex(item => item.id === itemId);
    world.useItem(player);
    world.updateActor(player, 0.9);
    assert.equal(player.buff, 'none');
    world.updateActor(player, 0.000001);
    assert.equal(player.buff, itemId);
    world.updateActor(player, 0.1);
    assert.equal(world.drainEvents().filter(event => event.type === 'itemUsed').length, 1);
  });
}
test('critical damage waits past its contact boundary and preserves the victim state until recovery', () => {
  const world = isolatedWorld();
  const player = world.player;
  const target = actor('soldier', 0, 0, {
    hp: 10000,
    maxHp: 10000
  });
  world.enemies = [target];
  world.startCritical(player, target, 'riposte');
  world.updateActor(player, 0.82);
  assert.equal(target.hp, 10000);
  world.updateActor(player, 0.000001);
  assert.ok(target.hp < 10000);
  assert.equal(target.state, 'victim');
  const hpAfterContact = target.hp;
  world.updateActor(player, 0.1);
  assert.equal(target.hp, hpAfterContact);
  assert.equal(world.drainEvents().filter(event => event.type === 'hit' && event.critical).length, 1);
});
