import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advanceGroundedActor } from '../src/combat/ground-motion.js';
import { CombatWorld } from '../src/combat/world.js';
test('ground motion snaps to raised ground and confines both horizontal coordinates', () => {
  const combatant = {
    x: 12,
    z: -12,
    y: 0,
    vy: 0
  };
  assert.equal(advanceGroundedActor(combatant, { ground: () => 2 }, 1 / 120), false);
  assert.deepEqual(combatant, {
    x: 11.5,
    z: -11.5,
    y: 2,
    vy: 0
  });
});
test('a falling actor lands once and its real combat update emits one landing event', () => {
  const world = new CombatWorld();
  const player = world.player;
  Object.assign(player, {
    y: 0.04,
    vy: -2
  });
  world.drainEvents();
  world.updateActor(player, 0.1);
  world.updateActor(player, 0.1);
  assert.equal(player.y, 0);
  assert.equal(player.vy, 0);
  const events = world.drainEvents();
  assert.equal(events.filter(event => event.type === 'groundContact').length, 1);
  assert.equal(events.filter(event => event.type === 'land').length, 0);
});
test('upward motion remains airborne and retains its gravity-adjusted velocity', () => {
  const combatant = {
    x: 0,
    z: 0,
    y: 1,
    vy: 4
  };
  assert.equal(advanceGroundedActor(combatant, { ground: () => 0 }, 0.1), false);
  assert.equal(combatant.vy, 2.2);
  assert.equal(combatant.y, 1.22);
});
