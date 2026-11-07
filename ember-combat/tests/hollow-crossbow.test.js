import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CombatWorld } from '../src/combat/world.js';
import { actor } from '../src/combat/actor.js';
import { Rig } from '../src/render/rig.js';
import { WAVE_DIFFICULTIES } from '../src/data/waves.js';

function fixture() {
  const world = new CombatWorld({ encounter: 'hollowCrossbow' });
  const enemy = world.enemies[0];
  Object.assign(enemy, { x: 0, z: 0, angle: 0, brain: 0 });
  Object.assign(world.player, { x: 0, z: 8, angle: Math.PI, hp: 10000, maxHp: 10000 });
  return { world, enemy };
}

function run(world, seconds) {
  for (let time = 0; time < seconds; time += 1 / 120) world.step(1 / 120);
}

test('hollow crossbow fires a traveling bolt and damages a distant target', () => {
  const { world, enemy } = fixture();
  run(world, 0.02);
  assert.equal(enemy.data.attackId, 'shot');
  assert.equal(enemy.data.ar, 140);
  run(world, 1.15);
  assert.equal(world.projectiles.length, 1);
  assert.equal(world.player.hp, world.player.maxHp);
  run(world, 0.7);
  assert.ok(world.player.hp < world.player.maxHp);
  assert.equal(world.equipmentFault, null);
});

test('hollow crossbow switches to a sword and uses ordinary hollow melee attacks', () => {
  const { world, enemy } = fixture();
  world.player.z = 2;
  run(world, 0.02);
  assert.equal(enemy.data.attackId, 'switchMelee');
  run(world, 0.5);
  assert.equal(enemy.ranged, false);
  assert.equal(enemy.hasShield, false);
  let meleeStarted = false;
  for (let time = 0; time < 4; time += 1 / 120) {
    world.step(1 / 120);
    meleeStarted ||= enemy.state === 'attack' && enemy.data.profile === 'basic';
  }
  assert.equal(meleeStarted, true);
  assert.ok(world.player.hp < world.player.maxHp);
  assert.equal(world.projectiles.length, 0);
});

test('hollow crossbow reuses soldier armor and the Balder crossbow through every firing phase', () => {
  const { world, enemy } = fixture();
  const rig = new Rig(enemy);
  const soldier = new Rig(actor('soldier', 0, 0));
  const balder = new Rig(actor('balderCrossbow', 0, 0));
  const shape = groups => groups.map(group => group.toJSON().object.children?.map(child => ({
    type: child.type, matrix: child.matrix, color: child.material ? group.children.find(mesh => mesh.uuid === child.uuid)?.material?.color?.getHex() : null
  })));
  assert.deepEqual(shape(rig.slots.armor.groups), shape(soldier.slots.armor.groups));
  assert.equal(rig.knightRanged.children.length, balder.knightRanged.children.length);
  world.startKnightAttack(enemy, 'shot');
  for (const time of [0, 0.7, 1.11, 1.7, 2.4]) {
    enemy.time = time;
    rig.update(0, time);
    rig.root.traverse(object => assert.ok(object.matrix.elements.every(Number.isFinite)));
    assert.equal(rig.knightMelee.visible, false);
  }
  rig.dispose();
  soldier.dispose();
  balder.dispose();
});

test('beginner and intermediate waves can spawn hollow crossbows', t => {
  for (const waveDifficulty of ['easy', 'normal']) {
    const pool = WAVE_DIFFICULTIES[waveDifficulty].types;
    t.mock.method(Math, 'random', () => (pool.indexOf('hollowCrossbow') + 0.5) / pool.length);
    const world = new CombatWorld({ mode: 'wave', waveDifficulty });
    assert.equal(world.enemies[0].type, 'hollowCrossbow');
    assert.equal(world.enemies[0].hp, 85);
    assert.equal(world.enemies[0].ranged, true);
    t.mock.restoreAll();
  }
});
