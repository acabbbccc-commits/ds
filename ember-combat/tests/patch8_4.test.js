import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PATCH8_EFFECTS, PATCH8_SUMMONER_PARTS } from '../patch8.js';
import { PATCH8_2_EFFECTS } from '../patch8_2.js';
import { installPatch8_3, PATCH8_3_EFFECTS } from '../patch8_3.js';
import { installPatch8_4 } from '../patch8_4.js';
import { CombatWorld } from '../src/combat/world.js';
import { Progression } from '../src/core/progression.js';

const dt = 1 / 120;
const idle = { move: { x: 0, y: 0 }, held: {}, released: {}, pressed: {} };

function fixture(parts, options = {}, worldOptions = {}) {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const progression = new Progression(storage);
  const items = parts.map(([effectId, secondaryEffectId], index) => ({
    id: index + 1, effectId, rhythmId: 'longShortShort', button: 'light',
    ...(secondaryEffectId && { secondaryEffectId })
  }));
  if (items.length) progression.data.comboParts = { items, slots: [items[0].id, items[1]?.id ?? null, null] };
  const world = new CombatWorld({
    weapon: 'sword', encounter: 'group', progression, combo: { continuousCombos: false }, ...worldOptions
  });
  world.aiFrozen = true;
  const target = world.enemies[0];
  Object.assign(target, { x: 0, z: 2, angle: Math.PI, hp: 20000, maxHp: 20000 });
  const context = { world, progression };
  const patch = installPatch8_4(context, options);
  const step = (pressed = {}) => world.step(dt, { ...idle, pressed });

  function perform(missedStages = []) {
    world.setState(target, 'parried', 2.5, { parriedBy: world.player.id });
    const session = world.comboState.session;
    for (const note of session.chart.notes) {
      while (session.elapsed + dt + 1e-8 < note.time) step();
      if (!missedStages.includes(note.stage)) step({ [note.button]: true });
    }
    for (let ticks = 0; world.comboState.session === session; ticks++) {
      assert.ok(ticks < 2000);
      step();
    }
    return session;
  }
  return { context, world, target, patch, perform, step, reload: () => new Progression(storage) };
}

test('existing copies receive independent rolls and keep them when reloaded', () => {
  const rolls = [0, 0.99];
  const f = fixture([['followup'], ['followup', 'followup']], { random: () => rolls.shift() });
  const [first, second] = f.patch.items;
  assert.equal(first.secondaryEffectId, 'repeat_next');
  assert.notEqual(second.secondaryEffectId, first.secondaryEffectId);
  assert.notEqual(second.secondaryEffectId, second.effectId);
  assert.equal(second.secondaryEffectId.startsWith('summon_'), false);
  const progression = f.reload();
  f.patch.uninstall();
  const restored = installPatch8_4({ world: f.world, progression }, {
    random() { assert.fail('valid saved effects are kept'); }
  });
  assert.deepEqual(restored.items, [first, second]);
  assert.deepEqual(restored.slots, [1, 2, null]);
});

test('starter parts and drops carry the rolled effect through pickup and saving', () => {
  const f = fixture([], { grantStarterParts: true, random: () => 0 });
  assert.equal(f.patch.items.length, 9);
  assert.ok(f.patch.items.every(({ effectId, secondaryEffectId }) => secondaryEffectId && secondaryEffectId !== effectId));
  assert.deepEqual(f.reload().data.comboParts.items, f.patch.items);
  f.target.hp = 0;
  f.world.kill(f.target);
  const [{ part, x, y, z }] = f.patch.drops;
  assert.equal(part.effectId, 'repeat_next');
  assert.equal(part.secondaryEffectId, 'magic_a_twice');
  Object.assign(f.world.player, { x, y, z });
  for (let tick = 0; tick < 25; tick++) f.step();
  assert.deepEqual(f.patch.items.at(-1), part);
  assert.deepEqual(f.reload().data.comboParts.items.at(-1), part);
});

test('evicted starter parts keep their three sections in the default build and after reloading', () => {
  const options = { grantStarterParts: true, random: () => 0 };
  const f = fixture([], options);
  const openingParts = f.patch.items.slice(0, 3);
  const [, firstEnemy, secondEnemy] = f.world.enemies;
  for (const enemy of [firstEnemy, secondEnemy]) {
    enemy.hp = 0;
    f.world.kill(enemy);
    const [{ x, y, z }] = f.patch.drops;
    Object.assign(f.world.player, { x, y, z });
    for (let tick = 0; tick < 25; tick++) f.step();
  }
  assert.equal(f.patch.items.length, 9);
  assert.deepEqual(f.patch.slots, [null, null, 3]);
  assert.deepEqual(f.perform().loadouts[0], openingParts);
  f.patch.uninstall();

  const progression = f.reload();
  const restored = installPatch8_4({ world: f.world, progression }, options);
  const session = f.perform();
  assert.deepEqual(session.loadouts[0], openingParts);
  assert.deepEqual(session.chart.notes.map(({ duration }) => duration),
    [0.75, 0.375, 0.375, 0.375, 0.75, 0.375, 0.375, 0.375, 0.75]);
  assert.ok(restored.equip(0, restored.items.at(-1).id));
  assert.deepEqual(f.perform().chart.notes.filter(note => note.stage === 1).map(note => note.duration), [1.5]);
});

test('a pre-fix save restores missing default parts and keeps deliberately empty slots', () => {
  const options = { grantStarterParts: true, random: () => 0 };
  const f = fixture([], options);
  const progression = f.reload();
  const saved = progression.data.comboParts;
  for (const set of [saved, ...saved.followupSets]) delete set.starterParts;
  saved.items = saved.items.filter(({ id }) => id > 2);
  saved.slots = [null, null, 3];
  saved.followupSets[0].slots[0] = null;
  f.patch.uninstall();
  const restored = installPatch8_4({ world: f.world, progression }, options);
  assert.deepEqual(restored.loadouts, [[null, null, 3], [null, 5, 6], [7, 8, 9]]);
  const { chart, loadouts } = f.perform();
  assert.equal(chart.notes.length, 9);
  assert.equal(loadouts[1][0], null);
});

test('a borrowed repeat applies to both effects on the next successful stage', () => {
  for (const missed of [[], [0], [1]]) {
    const f = fixture([['followup', 'repeat_next'], ['poison_strike', 'stamina_return']]);
    f.perform(missed);
    const events = f.world.drainEvents();
    const count = name => events.find(event => event.type === 'patch8EffectActivated' && event.name === name)?.count ?? 0;
    assert.equal(count('追撃'), missed.includes(0) ? 0 : 1);
    assert.equal(count('2連'), missed.length ? 0 : 1);
    const nextCount = missed.includes(1) ? 0 : missed.includes(0) ? 1 : 2;
    assert.equal(count('毒牙'), nextCount);
    assert.equal(count('息継ぎ'), nextCount);
    assert.equal(f.patch.poisonStacks(f.target), nextCount);
  }
});

test('replacing the installer keeps equipped parts and ignores additional effects', () => {
  const f = fixture([['poison_strike', 'poison_double'], ['aoe_prism', 'witch_astral_mark']]);
  f.perform();
  assert.equal(f.patch.poisonStacks(f.target), 2);
  assert.equal(f.patch.marksOn(f.target).rhythm, 1);
  f.patch.uninstall();
  const previous = installPatch8_3(f.context);
  assert.deepEqual(previous.slots, [1, 2, null]);
  f.perform();
  assert.equal(previous.poisonStacks(f.target), 1);
  assert.deepEqual(previous.marksOn(f.target), {});
});

test('wave synergy categories cover every available part with legal loadouts and hide Summoner recipes for other players', () => {
  const f = fixture([], {}, { mode: 'wave' });
  const ids = groups => new Set(groups.flatMap(({ sets }) => sets.flatMap(({ parts }) => parts.map(part => part.effectId))));
  const common = { ...PATCH8_EFFECTS, ...PATCH8_2_EFFECTS, ...PATCH8_3_EFFECTS };
  const normalGroups = f.patch.waveSynergyOptions();
  assert.deepEqual(ids(normalGroups), new Set(Object.keys(common)));
  assert.equal(f.patch.equipWaveSynergy('summon-attack'), false);
  f.world.player.summonerPlayer = true;
  const groups = f.patch.waveSynergyOptions();
  const effects = { ...common, ...PATCH8_SUMMONER_PARTS };
  assert.deepEqual(ids(groups), new Set(Object.keys(effects)));
  for (const { sets } of groups) {
    assert.ok(sets.length >= 1 && sets.length <= 3);
    for (const { parts, cost } of sets) {
      assert.ok(parts.length >= 2 && parts.length <= 3);
      assert.equal(cost, parts.reduce((sum, part) => sum + effects[part.effectId].cost, 0));
      assert.ok(cost <= 4);
    }
  }
});

test('a paused wave equips the whole chosen category in order and triggers its synergy without changing saved stock', () => {
  const f = fixture([['followup', 'stamina_return']], {}, { mode: 'wave' });
  const stored = f.reload().data.comboParts;
  f.context.mode = 'play';
  assert.equal(f.patch.equipWaveSynergy('poison', 1), false);
  f.context.mode = 'pause';
  f.patch.setWaveDropEnabled('poison_double', false);
  assert.equal(f.patch.equipWaveSynergy('poison', 3), false);
  assert.equal(f.patch.equipWaveSynergy('poison', 1), true);
  assert.deepEqual(f.patch.activeWaveSynergy, { id: 'poison', firstSet: 1 });
  f.context.mode = 'play';
  const session = f.perform();
  assert.deepEqual(session.loadouts.map(set => set.map(part => part?.effectId)), [
    ['venom_seed', 'venom_loaded_fang', 'poison_double'],
    ['witch_eclipse_mark', 'ground_venom_pool', 'poison_double'],
    ['repeat_next', 'magic_a_twice', 'poison_double']
  ]);
  assert.ok(session.chart.stageEffects.every(effects => effects.length === 1));
  assert.equal(f.patch.poisonStacks(f.target), 6);
  assert.deepEqual(f.patch.items, stored.items);
  assert.deepEqual(f.reload().data.comboParts, { ...stored, excludedWaveDrops: ['poison_double'] });

  f.patch.clearWaveSynergy();
  assert.equal(f.patch.activeWaveSynergy, null);
  assert.equal(f.perform().loadouts[0][0].effectId, 'followup');
  f.context.mode = 'pause';
  assert.equal(f.patch.equipWaveSynergy('cadence', 1), true);
  f.context.mode = 'play';
  const cadence = f.perform();
  assert.deepEqual(cadence.attacks.slice(0, 3), ['light', 'light', 'heavy']);
  f.world.reset(f.world.options);
  assert.equal(f.patch.activeWaveSynergy, null);
  assert.equal(f.patch.items[0].effectId, 'followup');
  assert.deepEqual(fixture([]).patch.waveSynergyOptions(), []);
});
