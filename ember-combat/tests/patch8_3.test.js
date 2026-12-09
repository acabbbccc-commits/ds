import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { PATCH8_EFFECTS } from '../patch8.js';
import { PATCH8_2_EFFECTS } from '../patch8_2.js';
import { installPatch8_3, PATCH8_3_EFFECTS } from '../patch8_3.js';
import { CombatWorld } from '../src/combat/world.js';
import { Progression } from '../src/core/progression.js';

const DT = 1 / 120;
const effects = Object.keys(PATCH8_3_EFFECTS);
const byEffect = (events, id, type = 'hit') => events.filter(event => event.type === type && event.patch8Effect === id);

function fixture(ids, options = {}) {
  const saved = new Map();
  const storage = { getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value) };
  const progression = new Progression(storage);
  const items = ids.map((effectId, index) => ({
    id: index + 1, effectId, rhythmId: 'longShortShort', button: options.buttons?.[index] ?? 'light'
  }));
  if (items.length) progression.data.comboParts = { items, slots: items.map(item => item.id) };
  const settings = { weapon: 'sword', encounter: 'group', progression, mode: options.mode, combo: { continuousCombos: false } };
  const world = new CombatWorld(settings);
  const context = { world, progression, mode: 'play', scene: { scene: new THREE.Scene(), update() {} } };
  const patch = installPatch8_3(context, { random: options.random ?? (() => 0) });
  world.aiFrozen = true;
  const [target, near, far] = world.enemies;
  for (const [enemy, x, z] of [[target, 0, 2], [near, 2, 2], [far, 9, 9]]) {
    if (enemy) Object.assign(enemy, { x, z, y: 0, hp: 20000, maxHp: 20000, angle: Math.PI });
  }
  const step = (pressed = {}) => world.step(DT, { move: { x: 0, y: 0 }, held: {}, released: {}, pressed });
  function until(condition) {
    for (let ticks = 0; !condition(); ticks++) {
      assert.ok(ticks < 1800, 'combat reached the expected state');
      step();
    }
  }
  function advance(seconds) {
    for (let tick = 0; tick < Math.ceil(seconds / DT); tick++) step();
  }
  function input(missed = []) {
    world.setState(target, 'parried', 2.5, { parriedBy: world.player.id });
    const session = world.comboState.session;
    for (const note of session.chart.notes) {
      until(() => session.elapsed + DT + 1e-8 >= note.time);
      if (!missed.includes(note.stage)) step({ [note.button]: true });
    }
    return session;
  }
  function field(id) {
    return patch.groundFields.find(area => area.id === id);
  }
  function visual() {
    return context.scene.scene.children.filter(object => object.name === 'patch8-ground-field');
  }
  return { settings, world, context, patch, target, near, far, until, advance, input, field, visual, reload: () => new Progression(storage) };
}

test('all ten distinct areas cast from successful base contacts, animate and dispose with the fight', () => {
  assert.equal(effects.length, 10);
  const geometries = new Set();
  for (const id of effects) {
    const f = fixture([id]);
    f.input([1, 2]);
    f.until(() => f.field(id));
    const [visual] = f.visual();
    const decoration = visual.children[2];
    assert.ok(decoration.children.length > 0, id);
    const outline = [];
    decoration.traverse(object => { outline.push(object.geometry?.type ?? object.type); });
    geometries.add(outline.join(','));
    const geometry = visual.children[0].geometry;
    let disposed = false;
    geometry.addEventListener('dispose', () => { disposed = true; });
    f.advance(0.15);
    f.world.reset(f.settings);
    assert.ok(disposed, id);
    assert.deepEqual(f.patch.groundFields, [], id);
    assert.deepEqual(f.visual(), [], id);
  }
  assert.equal(geometries.size, 10);
  const missed = fixture(['aoe_wave']);
  const session = missed.input([0]);
  missed.until(() => missed.world.comboState.session !== session);
  assert.equal(missed.world.drainEvents().some(event => event.type === 'patch8Field'), false);
});

test('gravity pulls only nearby eligible enemies and confirmed formation hits pull farther', () => {
  function firstPull(ids, boss = false) {
    const f = fixture(ids);
    if (boss) f.near.bossName = 'test boss';
    f.input();
    f.until(() => f.field('aoe_gravity'));
    const before = f.near.x;
    f.advance(0.37);
    assert.equal(f.far.x, 9);
    return before - f.near.x;
  }
  assert.ok(Math.abs(firstPull(['aoe_gravity']) - 0.35) < 1e-5);
  assert.ok(Math.abs(firstPull(['formation_flank', 'aoe_gravity']) - 0.75) < 1e-5);
  assert.equal(firstPull(['aoe_gravity'], true), 0);
});

test('frost preserves existing spell marks without adding them to neighboring targets', () => {
  const baseline = fixture(['witch_frost_needles']);
  const extended = fixture(['witch_frost_needles', 'aoe_preserve']);
  for (const f of [baseline, extended]) {
    f.input();
    f.until(() => f.patch.marksOn(f.target).execution);
    f.advance(8.3);
  }
  assert.deepEqual(baseline.patch.marksOn(baseline.target), {});
  assert.deepEqual(extended.patch.marksOn(extended.target), { execution: 1 });
  assert.deepEqual(extended.patch.marksOn(extended.near), {});
  extended.advance(4);
  assert.deepEqual(extended.patch.marksOn(extended.target), {});
});

test('poison ticks move earlier with poison amplification and preserve total damage', () => {
  const f = fixture(['poison_strike', 'aoe_poison', 'poison_double']);
  f.input();
  f.until(() => f.field('aoe_poison'));
  f.advance(0.55);
  const start = f.world.drainEvents().filter(event => event.type === 'patch7Dot');
  assert.deepEqual(byEffect(start, 'aoe_poison', 'patch7Dot').map(event => [event.id, event.damage]), [[f.target.id, 16]]);
  assert.equal(f.patch.poisonStacks(f.target), 2);
  assert.equal(f.patch.poisonStacks(f.near), 0);
  f.advance(21);
  const total = [...start, ...f.world.drainEvents().filter(event => event.type === 'patch7Dot')];
  assert.equal(total.reduce((sum, event) => sum + event.damage, 0), 200);
  assert.deepEqual(f.patch.damageByEffect, { poison_strike: 184, aoe_poison: 16 });
});

test('echo field copies frost-amplified stored echoes without consuming them', () => {
  function cast(ids) {
    const f = fixture(ids);
    f.input();
    f.until(() => f.field('aoe_echo'));
    f.advance(1.5);
    const events = f.world.drainEvents();
    assert.ok(byEffect(events, 'echo_seed').some(event => event.id === f.target.id));
    assert.ok(byEffect(events, 'aoe_echo').every(event => event.id !== f.far.id));
    return byEffect(events, 'aoe_echo').find(event => event.id === f.near.id).damage;
  }
  assert.ok(cast(['echo_seed', 'witch_frost_echo', 'aoe_echo']) > cast(['echo_seed', 'aoe_echo']));
});

test('fissure spreads queued hammer poise damage to secondary enemies', () => {
  for (const [ids, expected] of [[['aoe_fissure'], 12], [['witch_hammer_crush', 'aoe_fissure'], 28]]) {
    const f = fixture(ids);
    f.input();
    f.until(() => f.field('aoe_fissure'));
    Object.assign(f.near, { poise: 100, poiseTimer: 4 });
    f.advance(0.56);
    assert.deepEqual(byEffect(f.world.drainEvents(), 'aoe_fissure').map(event => event.id), [f.near.id]);
    assert.equal(f.near.poise, 100 - expected);
  }
});

test('the expanding wave reaches each band once and a button switch increases its reach', () => {
  for (const [button, radius] of [['light', 3], ['heavy', 4]]) {
    const f = fixture(['cadence_same', 'aoe_wave'], { buttons: ['light', button] });
    Object.assign(f.far, { x: 3.5, z: 2 });
    f.input();
    f.until(() => f.field('aoe_wave'));
    assert.equal(f.field('aoe_wave').radius, radius);
    const early = f.world.drainEvents();
    assert.equal(byEffect(early, 'aoe_wave').length, 0);
    f.advance(0.26);
    assert.deepEqual(byEffect(f.world.drainEvents(), 'aoe_wave').map(event => event.id), [f.target.id]);
    f.advance(0.88);
    assert.deepEqual(byEffect(f.world.drainEvents(), 'aoe_wave').map(event => event.id),
      button === 'heavy' ? [f.near.id, f.far.id] : [f.near.id]);
  }
});

test('rhythm adds a barrier charge and the barrier only intercepts hostile projectiles inside', () => {
  const f = fixture(['witch_astral_mark', 'aoe_barrier']);
  f.input();
  f.until(() => f.field('aoe_barrier'));
  const center = f.field('aoe_barrier');
  f.world.comboState.finish('complete');
  f.world.setState(f.world.player, 'idle');
  f.world.setState(f.target, 'idle');
  f.world.comboState.recoveryUntil = 0;
  const hit = projectile => f.world.hit(f.far, f.world.player, {
    ar: 20, poise: 0, kind: 'light', staminaDamage: 0, projectile, unparryable: true
  });
  Object.assign(f.world.player, { x: center.x + 3, z: center.z, y: center.y });
  const initial = f.world.player.hp;
  hit(true);
  assert.ok(f.world.player.hp < initial);
  Object.assign(f.world.player, { x: center.x, z: center.z });
  const outside = f.world.player.hp;
  hit(false);
  assert.ok(f.world.player.hp < outside);
  const afterMelee = f.world.player.hp;
  hit(true);
  hit(true);
  assert.equal(f.world.player.hp, afterMelee);
  hit(true);
  assert.ok(f.world.player.hp < afterMelee);
  assert.deepEqual(f.world.drainEvents().filter(event => event.type === 'patch8FieldContact').map(event => event.remaining), [1, 0]);
});

test('the prism buffs only three real spell hits and overlapping copies never multiply a hit', () => {
  const spell = 'witch_spiral_return';
  const base = fixture([spell]);
  base.input();
  base.advance(2);
  const damage = byEffect(base.world.drainEvents(), spell)[0].damage;
  for (const [ids, charges] of [[['aoe_prism', spell, spell], [2, 1, 0]], [['repeat_next', 'aoe_prism', spell], [2, 1, 0]]]) {
    const f = fixture(ids);
    f.input();
    f.advance(4);
    const events = f.world.drainEvents();
    assert.deepEqual(events.filter(event => event.type === 'patch8FieldContact').map(event => event.remaining), charges);
    const hits = byEffect(events, spell).map(event => event.damage);
    assert.ok(hits.slice(0, 3).every(value => value > damage && value < damage * 1.6));
    assert.ok(hits.slice(3).every(value => value === damage));
  }
});

test('hourglass adds exactly one pulse to each overlapping repeating ground or magic field', () => {
  for (const [fieldId, expected] of [['ground_execution', 6], ['witch_hammer_quake', 3]]) {
    const f = fixture([fieldId, 'aoe_hourglass', 'aoe_hourglass']);
    f.input();
    f.advance(6);
    const events = f.world.drainEvents();
    assert.deepEqual(events.filter(event => event.type === 'patch8FieldExtended').map(event => event.effectId), [fieldId]);
    assert.equal(byEffect(events, fieldId).filter(event => event.id === f.target.id).length, expected);
  }
  const single = fixture(['witch_lotus_bloom', 'aoe_hourglass']);
  single.input();
  single.advance(3);
  assert.equal(single.world.drainEvents().some(event => event.type === 'patch8FieldExtended'), false);
});

test('a death nova starts at the first casualty, including a primary killed before the combo ends', () => {
  const f = fixture(['aoe_death_nova']);
  f.input();
  f.until(() => f.field('aoe_death_nova'));
  const { x, z } = f.field('aoe_death_nova');
  Object.assign(f.target, { x: x + 2, z, hp: 0 });
  Object.assign(f.near, { x: x + 3.4, z });
  Object.assign(f.far, { x: x - 2, z });
  f.world.kill(f.target);
  f.advance(0.32);
  assert.deepEqual(byEffect(f.world.drainEvents(), 'aoe_death_nova').map(event => event.id), [f.near.id]);
  f.far.hp = 0;
  f.world.kill(f.far);
  f.advance(0.4);
  assert.equal(byEffect(f.world.drainEvents(), 'aoe_death_nova').length, 0);
});

test('pause freezes the field and animation, and interruption removes the pending shot', () => {
  const f = fixture(['aoe_echo']);
  f.input();
  f.until(() => f.field('aoe_echo'));
  const [visual] = f.visual();
  const mirror = visual.children[2].children[0];
  const rotation = mirror.rotation.z;
  f.context.mode = 'pause';
  f.advance(0.9);
  assert.equal(mirror.rotation.z, rotation);
  assert.equal(byEffect(f.world.drainEvents(), 'aoe_echo').length, 0);
  f.context.mode = 'play';
  f.world.comboState.finish('interrupted');
  f.advance(0.7);
  assert.deepEqual(f.patch.groundFields, []);
  assert.equal(byEffect(f.world.drainEvents(), 'aoe_echo').length, 0);
});

test('wave mark indicators follow the enemy and are removed on expiration, reset and uninstall', () => {
  const f = fixture(['blaze_seed', 'venom_seed', 'rhythm_seed'], { mode: 'wave' });
  const render = () => f.context.scene.update(DT);
  const indicators = () => f.context.scene.scene.children.filter(object => object.name === 'patch8-mark-indicator');
  const session = f.input();
  f.until(() => f.patch.marksOn(f.target).blaze === 2);
  render();
  const [indicator] = indicators();
  const flame = indicator.getObjectByName('blaze');
  assert.ok(flame.scale.x > 1);
  f.context.mode = 'pause';
  render();
  assert.equal(indicator.visible, false);
  f.context.mode = 'play';
  f.until(() => f.world.comboState.session !== session);
  f.advance(0.5);
  f.target.x += 0.3;
  render();
  assert.equal(indicator.visible, true);
  assert.equal(indicator.position.x, f.target.x);
  assert.deepEqual(indicator.children.map(arc => arc.name), ['blaze', 'venom', 'rhythm']);
  assert.equal(flame.scale.x, 1);

  let materialDisposed = false;
  flame.material.addEventListener('dispose', () => { materialDisposed = true; });
  f.advance(8);
  render();
  assert.deepEqual(indicators(), []);
  assert.ok(materialDisposed);

  f.input([1, 2]);
  f.until(() => f.patch.marksOn(f.target).blaze === 2);
  render();
  assert.equal(indicators().length, 1);
  f.world.reset(f.settings);
  assert.deepEqual(indicators(), []);
  let geometryDisposed = false;
  flame.geometry.addEventListener('dispose', () => { geometryDisposed = true; });
  f.patch.uninstall();
  assert.ok(geometryDisposed);
});

test('all AoE drops join both pools alongside the earlier groups and persist when equipped', () => {
  const id = effects[0];
  const normal = fixture([], { random: () => (Object.keys(PATCH8_EFFECTS).length + 0.5) /
    (Object.keys(PATCH8_EFFECTS).length + effects.length + Object.keys(PATCH8_2_EFFECTS).length) });
  normal.target.hp = 0;
  normal.world.kill(normal.target);
  const [drop] = normal.patch.drops;
  assert.equal(drop.part.effectId, id);
  Object.assign(normal.world.player, { x: drop.x, y: drop.y, z: drop.z });
  normal.advance(0.25);
  assert.ok(normal.patch.equip(0, drop.part.id));
  const reloaded = normal.reload();
  const restored = installPatch8_3({ world: new CombatWorld({ progression: reloaded }), progression: reloaded });
  assert.equal(restored.slots[0], drop.part.id);

  const wave = fixture([], { mode: 'wave' });
  const group = wave.patch.waveDropOptions.filter(entry => entry.group === 'areaCombo');
  assert.deepEqual(group.map(entry => entry.id), effects);
  assert.ok(group.every(entry => entry.groupName === '範囲コンボ' && entry.enabled));
  for (const { id: other } of wave.patch.waveDropOptions) {
    if (other !== id) wave.patch.setWaveDropEnabled(other, false);
  }
  const [enemy] = wave.world.live();
  enemy.hp = 0;
  wave.world.kill(enemy);
  assert.deepEqual(wave.patch.drops.map(item => item.part.effectId), [id]);
});
