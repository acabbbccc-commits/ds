import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  actor,
  createPlayerForEncounter
} from '../src/combat/actor.js';
import {
  actor as publicActor,
  CombatWorld
} from '../src/combat/world.js';
import {
  encounterEnemyTypes,
  encounterSpawnPosition
} from '../src/combat/encounters.js';
import { Progression } from '../src/core/progression.js';
test('encounter selection preserves ordinary, group, boss and catalog mode priorities', () => {
  for (const [options, expected] of [
      [
        {},
        ['soldier', 'hollow']
      ],
      [
        { encounter: 'group' },
        ['hollow', 'soldier', 'spear']
      ],
      [
        { encounter: 'soldier-solo' },
        ['soldier']
      ],
      [
        { mode: 'blackKnight' },
        ['blackKnight']
      ],
      [
        {
          mode: 'knight',
          knightVariant: 'silverSpear'
        },
        ['silverSpear']
      ],
      [
        {
          mode: 'knight',
          knightVariant: 'unknown'
        },
        ['balderSword']
      ],
      [
        {
          mode: 'blackKnight',
          encounter: 'silverSword'
        },
        ['silverSword']
      ]
    ]) {
    assert.deepEqual(encounterEnemyTypes(options), expected);
    assert.deepEqual(new CombatWorld(options).enemies.map(enemy => enemy.type), expected);
  }
});
test('formation coordinates and staggered AI delays remain stable for solo and group enemies', () => {
  assert.deepEqual(encounterSpawnPosition(0, 1), {
    x: 0,
    z: -0.8,
    brain: 0.9
  });
  assert.deepEqual(encounterSpawnPosition(0, 2), {
    x: 0,
    z: -0.8,
    brain: 0.9
  });
  const group = new CombatWorld({ encounter: 'group' });
  assert.deepEqual(group.enemies.map(enemy => enemy.x), [-3.2, 0, 3.2]);
  assert.deepEqual(group.enemies.map(enemy => enemy.z), [-3, -3.7, -4.4]);
  assert.ok(group.enemies[0].brain < group.enemies[1].brain && group.enemies[1].brain < group.enemies[2].brain);
});
test('encounter results are independent and the existing actor export keeps its identity', () => {
  const selected = encounterEnemyTypes();
  selected.push('torch');
  assert.deepEqual(encounterEnemyTypes(), ['soldier', 'hollow']);
  assert.equal(publicActor, actor);
});
test('player construction applies saved equipment and levels after preliminary legacy loadout choices', () => {
  const progress = new Progression();
  progress.data.attributes.vitality = 1;
  progress.data.ring = 'favor';
  progress.data.armor = 'havel';
  progress.data.weaponLevels.sword = 3;
  const player = createPlayerForEncounter({
    ring: 'wolf',
    load: 20,
    weapon: 'sword'
  }, progress);
  assert.equal(player.armorSet, 'havel');
  assert.equal(player.ring, 'favor');
  assert.equal(player.maxHp, 749);
  assert.equal(player.hp, player.maxHp);
  assert.equal(player.maxStamina, 114);
  assert.equal(player.poise, 121);
  assert.equal(player.weaponLevels.sword, 3);
  player.weaponLevels.sword = 4;
  assert.equal(progress.data.weaponLevels.sword, 3);
});
