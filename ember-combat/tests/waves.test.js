import {
  WAVE_DIFFICULTIES,
  WAVE_RANKING
} from '../src/data/waves.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CombatWorld } from '../src/combat/world.js';

function defeat(world, enemy) {
  enemy.hp = 0;
  world.kill(enemy);
}
test('seven waves wait for all kills and award victory only after the final black knight', () => {
  for (const waveDifficulty of Object.keys(WAVE_DIFFICULTIES)) {
    for (let run = 0; run < 30; run++) {
      const world = new CombatWorld({
        mode: 'wave',
        waveDifficulty
      });
      world.aiFrozen = true;
      world.player.hp = 321;
      world.flasks = 2;
      for (const [index, count] of [1, 1, 2, 2, 3, 3, 1].entries()) {
        assert.equal(world.wave, index + 1);
        const enemies = world.live();
        assert.equal(enemies.length, count);
        assert.equal(new Set(enemies.map(e => e.type)).size, count);
        if (index === 6) {
          assert.equal(enemies[0].type, 'blackKnight');
          assert.equal(enemies[0].hp, 750);
          assert.equal(world.blackKnightMode, false);
          assert.equal(world.knightDrill, null);
        } else {
          assert.ok(enemies.every(e => WAVE_DIFFICULTIES[waveDifficulty].types.includes(e.type)));
          for (const enemy of enemies) {
            if (enemy.type === 'heavyMace') {
              assert.equal(enemy.hp, 520);
            }
            if (enemy.type === 'balderSword') {
              assert.equal(enemy.hp, 230);
            }
          }
        }
        for (const [i, enemy] of enemies.entries()) {
          defeat(world, enemy);
          if (i < count - 1) {
            world.step(1 / 120);
            assert.equal(world.wave, index + 1);
            assert.equal(world.finished, false);
          }
        }
        assert.equal(world.finished, index === 6);
        assert.equal(world.drainEvents().filter(e => e.type === 'victory').length, index === 6 ? 1 : 0);
        world.step(1 / 120);
        assert.equal(world.player.hp, 321);
        assert.equal(world.flasks, 2);
      }
      assert.equal(world.wave, 7);
      assert.equal(world.kills, 13);
      assert.equal(world.live().length, 0);
      world.step(1 / 120);
      assert.equal(world.drainEvents().some(e => e.type === 'waveStarted'), false);
    }
  }
});
test('defeat cancels pending waves and retry resets all progress', () => {
  const world = new CombatWorld({ mode: 'wave' });
  defeat(world, world.live()[0]);
  defeat(world, world.player);
  world.step(1 / 120);
  assert.equal(world.wave, 1);
  assert.equal(world.finished, true);
  assert.equal(world.drainEvents().some(e => e.type === 'victory'), false);
  world.reset();
  assert.equal(world.wave, 1);
  assert.equal(world.kills, 0);
  assert.equal(world.finished, false);
  assert.equal(world.live().length, 1);
  assert.equal(world.flasks, 5);
  world.reset({ encounter: 'group' });
  assert.equal(world.waveMode, false);
  assert.equal(world.live().length, 3);
  for (const enemy of world.live()) {
    defeat(world, enemy);
  }
  assert.equal(world.finished, true);
});
test('wave spawns stay separated, inside the arena and away from the player at edges and across the flat arena', () => {
  for (const [x, z] of [[0,0], [-11.5,-11.5], [-11.5,11.5], [11.5,-11.5], [11.5,11.5], [-9,0]]) {
    const world = new CombatWorld({ mode: 'wave' });
    Object.assign(world.player, {
      x,
      z
    });
    world.enemies = [];
    world.wave = 4;
    world.spawnWave();
    const enemies = world.live();
    assert.equal(enemies.length, 3);
    for (const enemy of enemies) {
      assert.ok(Math.hypot(enemy.x - x, enemy.z - z) > 3);
      assert.ok(Math.abs(enemy.x) <= 11.5 && Math.abs(enemy.z) <= 11.5);
      assert.equal(enemy.y, world.ground(enemy.x, enemy.z));
    }
    for (let i = 0; i < enemies.length; i++) {
      for (let j = i + 1; j < enemies.length; j++) {
        assert.ok(Math.hypot(enemies[i].x - enemies[j].x, enemies[i].z - enemies[j].z) > 0.7);
      }
    }
  }
});
test('difficulty pools follow consecutive strength ranks and contain distinct types', () => {
  for (const [id, firstRank, lastRank] of [['easy',10,15], ['normal',7,12], ['hard',5,9], ['extreme',2,6]]) {
    const group = WAVE_DIFFICULTIES[id];
    assert.equal(group.firstRank, firstRank);
    assert.equal(group.lastRank, lastRank);
    assert.equal(new Set(group.types).size, lastRank - firstRank + 1);
    assert.deepEqual(group.types, WAVE_RANKING.slice(firstRank - 2, lastRank - 1));
    assert.equal(group.types.includes('blackKnight'), false);
    const world = new CombatWorld({
      mode: 'wave',
      waveDifficulty: id
    });
    defeat(world, world.live()[0]);
    world.step(1 / 120);
    world.reset();
    assert.equal(world.waveDifficulty, id);
    assert.equal(world.wave, 1);
    assert.equal(world.kills, 0);
    assert.ok(group.types.includes(world.live()[0].type));
  }
  assert.equal(new CombatWorld({
    mode: 'wave',
    waveDifficulty: 'invalid'
  }).waveDifficulty, 'easy');
});
