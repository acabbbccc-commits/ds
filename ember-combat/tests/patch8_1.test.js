import assert from 'node:assert/strict';
import { test } from 'node:test';
import { installPatch8_1 } from '../patch8_1.js';
import { CombatWorld } from '../src/combat/world.js';
import { Progression } from '../src/core/progression.js';

const idleInput = { move: { x: 0, y: 0 }, pressed: {}, held: {}, released: {} };
const itemIds = items => items.map(item => item.id);

function fixture(savedParts) {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  if (savedParts) {
    const old = new Progression(storage);
    old.data.comboParts = savedParts;
    old.save();
  }
  const progression = new Progression(storage);
  const options = { weapon: 'sword', encounter: 'group', progression };
  const world = new CombatWorld(options);
  const patch = installPatch8_1({ world, progression }, { random: () => 0, dropChance: 1 });
  world.aiFrozen = true;

  function kill(enemy, x = enemy.x, z = enemy.z) {
    Object.assign(enemy, { hp: 0, x, z });
    world.kill(enemy);
  }

  function pickUp(drop) {
    const { x, y, z } = drop;
    Object.assign(world.player, { x, y, z });
    for (let i = 0; i < 25; i++) world.step(1 / 120, idleInput);
    assert.ok(patch.items.some(item => item.id === drop.part.id), 'ground item was collected');
    assert.ok(!patch.drops.some(item => item.part.id === drop.part.id), 'collected item was removed from the ground');
    return drop.part.id;
  }

  function nextFight() {
    world.reset(options);
    world.aiFrozen = true;
  }

  return { world, patch, kill, pickUp, nextFight, reload: () => new Progression(storage) };
}

test('the tenth pickup evicts the earliest pickup even when that item spawned second and was equipped', () => {
  const f = fixture();
  const [firstEnemy, secondEnemy] = f.world.enemies;
  f.kill(firstEnemy, -5, -5);
  f.kill(secondEnemy, 5, 5);
  const [firstDrop, secondDrop] = f.patch.drops;
  assert.ok(firstDrop.part.id < secondDrop.part.id);
  const oldest = f.pickUp(secondDrop);
  const survivor = f.pickUp(firstDrop);
  assert.ok(f.patch.equip(0, oldest));
  assert.ok(f.patch.equip(1, survivor));
  const collected = [oldest, survivor];
  for (let count = 3; count <= 10; count++) {
    f.nextFight();
    f.kill(f.world.enemies[0], -5, -5);
    collected.push(f.pickUp(f.patch.drops[0]));
    assert.deepEqual(itemIds(f.patch.items), collected.slice(-9));
    assert.deepEqual(f.patch.slots, [count === 10 ? null : oldest, survivor, null]);
  }
  const lastPickup = f.world.drainEvents().find(event => event.type === 'patch8Pickup');
  assert.deepEqual(itemIds(lastPickup.evicted), [oldest]);
  const saved = f.reload().data.comboParts;
  assert.deepEqual(itemIds(saved.items), collected.slice(1));
  assert.deepEqual(saved.slots, [null, survivor, null]);
});

test('overfull saves migrate by saved acquisition order and collected victory rewards use the same limit', () => {
  const ids = [63, 2, 99, 17, 31, 5, 11, 13, 7, 29, 19, 9];
  const f = fixture({
    enabled: true,
    excludedWaveDrops: ['fire_chain'],
    items: ids.map(id => ({ id, effectId: 'poison_strike', rhythmId: 'single' })),
    slots: [63, 17, 19],
    followupSets: [{ slots: [31, 13, null] }, { slots: [5, 7, 9] }]
  });
  const recent = ids.slice(-9);
  assert.deepEqual(itemIds(f.patch.items), recent);
  assert.deepEqual(f.patch.slots, [null, 17, 19]);
  assert.deepEqual(f.patch.loadouts.slice(1), [[31, 13, null], [5, 7, 9]]);
  assert.deepEqual(itemIds(f.reload().data.comboParts.items), recent);
  assert.deepEqual(f.reload().data.comboParts.slots, [null, 17, 19]);

  for (const enemy of f.world.enemies) f.kill(enemy);
  assert.equal(f.world.outcome, 'victory');
  const pickups = f.world.drainEvents().filter(event => event.type === 'patch8Pickup');
  assert.equal(pickups.length, 3);
  const expected = [...recent.slice(3), ...itemIds(pickups.map(event => event.part))];
  assert.deepEqual(itemIds(f.patch.items), expected);
  assert.deepEqual(f.patch.slots, [null, null, 19]);
  const saved = f.reload().data.comboParts;
  assert.deepEqual(itemIds(saved.items), expected);
  assert.deepEqual(saved.slots, [null, null, 19]);
  assert.deepEqual(saved.followupSets.map(set => set.slots), [[null, 13, null], [null, 7, 9]]);
  assert.deepEqual(saved.excludedWaveDrops, ['fire_chain']);
});
