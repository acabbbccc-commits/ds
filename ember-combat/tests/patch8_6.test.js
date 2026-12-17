import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Scene } from 'three';
import { installPatch8_6, PATCH8_6_EFFECTS, PATCH8_POISON_DROP_TEST } from '../patch8_6.js';
import { CombatWorld } from '../src/combat/world.js';
import { Progression } from '../src/core/progression.js';
import { incomingAttackPower, positiveDamage } from '../src/data/combat-balance.js';
import { createPatch8PoisonEffects } from '../src/render/patch8-poison-effects.js';

const dt = 1 / 120;

function fixture(parts = [], random = () => 0, scene) {
  const values = new Map();
  const progression = new Progression({ getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) });
  const items = parts.map(([effectId, secondaryEffectId = 'stamina_return', button = 'light'], index) => ({
    id: index + 1, effectId, secondaryEffectId, button, rhythmId: 'longShortShort'
  }));
  if (items.length) progression.data.comboParts = { items, slots: items.map(({ id }) => id) };
  const world = new CombatWorld({
    progression, weapon: 'sword', encounter: 'group', combo: { showDemonstration: false, continuousCombos: false }
  });
  const context = { world, scene };
  const patch = installPatch8_6(context, { random });
  world.aiFrozen = true;
  const target = world.enemies[0];
  for (const enemy of world.enemies) Object.assign(enemy, { hp: 20000, maxHp: 20000 });
  Object.assign(target, { x: 0, z: 2, angle: Math.PI });
  const step = (pressed = {}) => world.step(dt, { move: { x: 0, y: 0 }, held: {}, released: {}, pressed });
  function advance(seconds) {
    for (let tick = 0; tick < seconds / dt; tick++) step();
  }
  function perform(enemy = world.enemies[0]) {
    world.setState(enemy, 'parried', 2.5, { parriedBy: world.player.id });
    const session = world.comboState.session;
    for (const note of session.chart.notes) {
      while (session.elapsed + dt + 1e-8 < note.time) step();
      step({ [note.button]: true });
    }
    for (let tick = 0; world.comboState.session === session; tick++) {
      assert.ok(tick < 1200);
      step();
    }
  }
  return { context, world, progression, patch, target, step, advance, perform };
}

test('a test Wave shop offers only poison primaries and secondaries and keeps the saved exclusions', () => {
  const { patch, world, progression, step } = fixture();
  const group = PATCH8_POISON_DROP_TEST.group;
  const ids = Object.keys(PATCH8_6_EFFECTS);
  patch.setWaveDropGroupEnabled(group, false);
  const waveDropTestGroups = [group];
  const start = (mode, tests = waveDropTestGroups) => world.reset({ progression, mode, waveStage: 5, waveDropTestGroups: tests });
  function clearWave() {
    for (const enemy of world.live()) {
      enemy.hp = 0;
      world.kill(enemy);
    }
    const { offers } = patch.waveShop;
    patch.closeWaveShop();
    step();
    return offers;
  }
  start('wave');
  const trial = patch.waveSynergyOptions().find(({ id }) => id === 'poison-battle');
  assert.deepEqual(trial.sets.map(({ cost }) => cost), [4, 4, 4]);
  assert.ok(trial.sets.every(({ parts }) => parts.every(({ effectId }) => ids.includes(effectId))));
  assert.equal(patch.equipWaveSynergy('poison-battle', 2), true);
  const offers = world.waveCounts.flatMap(clearWave);
  assert.equal(offers.length, world.waveCounts.length * 3);
  assert.equal(new Set(offers.map(part => part.effectId)).size, offers.length);
  assert.ok(offers.every(({ effectId, secondaryEffectId }) =>
    ids.includes(effectId) && ids.includes(secondaryEffectId) && effectId !== secondaryEffectId));
  assert.deepEqual(progression.data.comboParts.excludedWaveDrops, ids);
  start('wave');
  assert.equal(clearWave()[0].effectId, offers[0].effectId);
  start('wave', []);
  assert.equal(clearWave()[0].effectId, 'repeat_next');
  start('normal');
  const [enemy] = world.live();
  enemy.hp = 0;
  world.kill(enemy);
  assert.equal(patch.drops[0].part.effectId, 'repeat_next');
});

test('stack limit reaches 18 and the extra stacks still tick when the cap returns to normal', () => {
  const f = fixture([['venom_fracture', 'repeat_next'], ['venom_needles', 'poison_double'], ['venom_extract']]);
  f.perform();
  assert.equal(f.patch.poisonStacks(f.target), 18);
  f.advance(10);
  assert.equal(f.patch.poisonStacks(f.target), 18);
  assert.ok(f.patch.damageByEffect.venom_needles > 0);
  f.advance(11);
  assert.equal(f.patch.poisonStacks(f.target), 0);
});

test('haste and extension preserve concentrated poison damage and rupture spends stacks once', () => {
  const fast = fixture([['venom_spike', 'venom_haste', 'heavy'], ['venom_preserve']]);
  fast.perform();
  assert.equal(fast.patch.poisonStacks(fast.target), 3);
  fast.advance(7);
  assert.equal(fast.patch.poisonStacks(fast.target), 0);
  assert.equal(fast.patch.damageByEffect.venom_spike, 3 * 65 * 2);

  const burst = fixture([['venom_spike', 'stamina_return', 'heavy'], ['venom_rupture']]);
  burst.perform();
  assert.equal(burst.patch.poisonStacks(burst.target), 0);
  assert.equal(burst.patch.damageByEffect.venom_rupture, 3 * 18 * 2);
});

test('coating only charges on the player’s direct hits and evasion spreads from the warp origin once', () => {
  const f = fixture([['venom_coating', 'venom_evasion']]);
  const { world, patch } = f;
  const enemy = world.enemies[1];
  assert.ok(f.patch.equip(2, 1));
  f.perform();
  assert.equal(patch.poisonStacks(f.target), 2);
  assert.equal(patch.poisonStacks(enemy), 0);
  Object.assign(enemy, { x: -5, z: 0, y: 0 });
  world.setState(enemy, 'idle');
  world.emit('hit', enemy, { damage: 1, from: f.target.id });
  assert.equal(patch.poisonStacks(enemy), 0);
  world.hit(world.player, enemy, { ar: 5, poise: 0, kind: 'light', unparryable: true, unguardable: true });
  assert.equal(patch.poisonStacks(enemy), 1);
  world.emit('witchWarp', world.player, { from: { x: -5, y: 0, z: 0 } });
  world.emit('witchWarp', world.player, { from: { x: -5, y: 0, z: 0 } });
  assert.equal(patch.poisonStacks(enemy), 3);
});

test('equipped opening poison affects all fresh enemies as each Wave spawns', () => {
  const { world, patch, progression, step } = fixture([['venom_omen'], ['venom_extract', 'venom_omen']]);
  world.reset({ progression, mode: 'wave', waveStage: 2 });
  const firstWave = world.live();
  assert.ok(firstWave.every(enemy => patch.poisonStacks(enemy) === 1));
  for (const enemy of firstWave) {
    enemy.hp = 0;
    world.kill(enemy);
  }
  patch.closeWaveShop();
  step();
  assert.equal(world.wave, 2);
  assert.ok(world.live().length && world.live().every(enemy => patch.poisonStacks(enemy) === 1));
  assert.ok(firstWave.every(enemy => patch.poisonStacks(enemy) === 0));
});

test('random poison repeats on a single enemy and enables the conditional follow-up', () => {
  const clean = fixture([['venom_second_strike']]);
  clean.perform();
  assert.equal(clean.patch.damageByEffect.venom_second_strike, undefined);

  const rolls = [0.9, 0.9, 0.3];
  const f = fixture([['venom_scatter'], ['venom_second_strike']], () => rolls.shift());
  f.perform();
  assert.deepEqual(f.world.enemies.map(f.patch.poisonStacks), [1, 0, 2]);
  assert.deepEqual(rolls, []);
  assert.ok(f.patch.damageByEffect.venom_second_strike > 0);
});

test('the one-use cloud poisons every enemy and weakens attacks for eight seconds', () => {
  const f = fixture([['venom_weakening_cloud']]);
  const { world, patch } = f;
  const attacker = world.enemies[2];
  Object.assign(world.player, { hp: 20000, maxHp: 20000 });
  f.perform();
  assert.deepEqual(world.enemies.map(patch.poisonStacks), [2, 2, 2]);
  f.advance(1.6);
  const damage = { ar: 400, poise: 0, kind: 'light', unparryable: true, unguardable: true };
  function incomingDamage() {
    const hp = world.player.hp;
    world.hit(attacker, world.player, damage);
    return hp - world.player.hp;
  }
  assert.equal(incomingDamage(), positiveDamage(incomingAttackPower(attacker, 300)));
  f.advance(8);
  assert.equal(incomingDamage(), positiveDamage(incomingAttackPower(attacker, 400)));
  f.perform();
  assert.deepEqual(world.enemies.map(patch.poisonStacks), [2, 2, 2]);
  world.reset();
  world.aiFrozen = true;
  for (const enemy of world.enemies) Object.assign(enemy, { hp: 20000, maxHp: 20000 });
  f.perform();
  assert.deepEqual(world.enemies.map(patch.poisonStacks), [2, 2, 2]);
});

test('a poisoned casualty detonates once for its max HP across the encounter', () => {
  const f = fixture([['venom_death_seed']]);
  const { world, patch, target } = f;
  const [, near, far] = world.enemies;
  Object.assign(far, { x: -10, z: 10 });
  target.maxHp = 3000;
  f.perform();
  assert.equal(patch.poisonStacks(target), 2);
  near.hp = 1000;
  target.hp = 1;
  const startingHp = far.hp;
  f.advance(0.22);
  assert.equal(startingHp - far.hp, target.maxHp);
  assert.equal(near.state, 'dead');
  assert.equal(world.kills, 2);
  assert.equal(patch.damageByEffect.venom_death_seed >= 4000, true);
  world.kill(target);
  assert.equal(startingHp - far.hp, target.maxHp);
});

test('battle-long poison powers still apply after eight seconds, honor guard and expire on reset', () => {
  const f = fixture([['venom_aura'], ['venom_enduring_blade']]);
  const { world, patch } = f;
  f.perform();
  f.advance(9);
  assert.ok(world.enemies.every(enemy => patch.poisonStacks(enemy) >= 3));

  const enemy = world.enemies[2];
  world.setState(enemy, 'guard');
  Object.assign(enemy, { x: 0, z: 2, angle: Math.PI, guard: true, shield: 'kite' });
  Object.assign(world.player, { x: 0, z: 0 });
  const hit = { ar: 50, poise: 0, kind: 'light', staminaDamage: 1, unparryable: true, continuous: true };
  const stacks = patch.poisonStacks(enemy);
  world.hit(world.player, enemy, hit);
  assert.equal(patch.poisonStacks(enemy), stacks);
  enemy.guard = false;
  world.hit(world.player, enemy, hit);
  assert.equal(patch.poisonStacks(enemy), stacks + 1);

  world.reset();
  world.aiFrozen = true;
  f.advance(3.2);
  assert.ok(world.enemies.every(enemy => patch.poisonStacks(enemy) === 0));
  world.hit(world.player, world.enemies[0], { ...hit, unguardable: true });
  assert.equal(patch.poisonStacks(world.enemies[0]), 0);
});

test('triplication inherits the remaining concentrated poison and can only trigger once', () => {
  const f = fixture([['venom_spike', 'stamina_return', 'heavy'], ['venom_triplicate']]);
  f.perform();
  assert.equal(f.patch.poisonStacks(f.target), 9);
  f.advance(9);
  assert.equal(f.patch.poisonStacks(f.target), 0);
  assert.equal(f.patch.damageByEffect.venom_spike, 3 * 40 * 2);
  assert.ok(f.patch.damageByEffect.venom_triplicate > 6 * 30 * 2);
  f.perform();
  assert.equal(f.patch.poisonStacks(f.target), 3);
});

test('each poison part builds a distinct animated shape and releases expired visuals', () => {
  const scene = new Scene();
  const effects = createPatch8PoisonEffects(scene);
  const root = scene.getObjectByName('patch8-poison-effects');
  const target = { x: 1, y: 0.6, z: -2 };
  const signatures = new Set();
  const ids = Object.keys(PATCH8_6_EFFECTS);
  for (const id of ids) {
    effects.play(id, target, { from: { x: -1, y: 0.5, z: -3 } });
    const visual = root.getObjectByName(id);
    assert.ok(visual, id);
    assert.deepEqual(visual.position.toArray(), [target.x, target.y + 0.025, target.z]);
    const parts = [];
    visual.traverse(object => { if (object.isMesh) parts.push(object); });
    assert.ok(parts.length, id);
    const before = parts.map(part => [...part.position.toArray(), ...part.scale.toArray()]);
    signatures.add(parts.map(part => [part.geometry.type, JSON.stringify(part.geometry.parameters)].join()).sort().join('|'));
    effects.update(0.22);
    assert.notDeepEqual(parts.map(part => [...part.position.toArray(), ...part.scale.toArray()]), before, id);
    effects.update(1);
    assert.equal(root.children.length, 0);
  }
  assert.equal(signatures.size, ids.length);
  effects.dispose();
  assert.equal(root.parent, null);
});

test('combat effects follow confirmed hits and the warp origin, pause, and clear on reset', () => {
  const scene = { scene: new Scene(), update() {} };
  const f = fixture([['venom_needles'], ['venom_evasion']], undefined, scene);
  f.perform();
  const root = scene.scene.getObjectByName('patch8-poison-effects');
  const needles = root.children.filter(effect => effect.name === 'venom_needles');
  assert.equal(needles.length, 3);
  assert.equal(root.children.filter(effect => effect.name === 'venom_evasion').length, 1);

  scene.update(1);
  const origin = { x: -5, y: 0.4, z: -4 };
  f.world.emit('witchWarp', f.world.player, { from: origin });
  assert.equal(root.children.length, 1);
  const [wake] = root.children;
  assert.deepEqual(wake.position.toArray(), [origin.x, origin.y + 0.025, origin.z]);
  f.context.mode = 'pause';
  scene.update(2);
  assert.equal(root.children[0], wake);
  f.world.reset();
  assert.equal(root.children.length, 0);
});
