import assert from 'node:assert/strict';
import { test } from 'node:test';
import { installPatch7 } from '../patch7.js';
import { installPatch9 } from '../patch9.js';
import { installPatch8, PATCH8_EFFECTS, PATCH8_SUMMONER_PARTS } from '../patch8.js';
import { installPatch10_1 } from '../patch10_1.js';
import { actor, CombatWorld } from '../src/combat/world.js';
import { Progression } from '../src/core/progression.js';
import { PATCH8_LINK_PARTS } from '../src/data/patch8-link-parts.js';
import { createComboGauge } from '../src/ui/combo-gauge.js';
import { createPartDamageDisplay } from '../src/ui/patch8-part-damage.js';
import { createCombatFixture } from './helpers/combat.js';

const dt = 1 / 120;
const empty = { move: { x: 0, y: 0 }, pressed: {}, held: {}, released: {} };

function memoryStorage() {
  const values = new Map();
  return { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
}

function fixture(parts = [], options = {}, combo = {}) {
  const storage = memoryStorage();
  const progression = new Progression(storage);
  const items = parts.map(([effectId, rhythmId = 'single', button], index) => ({ id: index + 1, effectId, rhythmId, button }));
  if (items.length) {
    progression.data.comboParts = { items, slots: items.slice(0, 3).map(item => item.id) };
    progression.save();
  }
  const world = new CombatWorld({
    weapon: 'sword', encounter: 'group', progression, combo: { random: () => 1, continuousCombos: false, ...combo }
  });
  world.aiFrozen = true;
  const [target, near, far] = world.enemies;
  Object.assign(target, { x: 0, z: 2, angle: Math.PI, hp: 20000, maxHp: 20000 });
  Object.assign(near, { x: 2, z: 2, hp: 20000, maxHp: 20000 });
  Object.assign(far, { x: 10, z: 10, hp: 20000, maxHp: 20000 });
  const context = { world, progression };
  const patch = installPatch8(context, options);
  function step(pressed = {}) {
    world.step(dt, { ...empty, pressed });
  }
  function advance(seconds) {
    for (let i = 0; i < Math.ceil(seconds / dt); i++) step();
  }
  function begin(enemy = target) {
    world.setState(enemy, 'parried', 2.5, { parriedBy: world.player.id });
    return world.comboState.session;
  }
  function playInput(session, missedStages = [], offset = 0, missedNotes = []) {
    for (const [index, note] of session.chart.notes.entries()) {
      const inputTime = note.time + offset;
      while (session.elapsed + dt + 1e-8 < inputTime) step();
      if (!missedStages.includes(note.stage) && !missedNotes.includes(index)) step({ [note.button]: true });
    }
  }
  function playRound(session, missedStages, offset, missedNotes) {
    playInput(session, missedStages, offset, missedNotes);
    for (let i = 0; world.comboState.session === session; i++) {
      assert.ok(i < 2000);
      step();
    }
    return session;
  }
  const perform = (missedStages, offset, missedNotes) => playRound(begin(), missedStages, offset, missedNotes);
  return { context, world, patch, storage, target, near, far, step, advance, begin, perform, playInput, playRound };
}

test('successful R1 and R2 stages trigger the normal strikes and automatic finisher', () => {
  const f = fixture([['stamina_return', 'longShortShort'], ['guard_charge', 'shortShortLong']]);
  const session = f.perform([], 0.2);
  assert.deepEqual(session.results, [true, true, true, true]);
  assert.equal(session.chart.previewSeconds, 4.5);
  assert.equal(session.chart.inputSeconds, 4.5);
  assert.deepEqual(session.attacks, ['light', 'heavy', 'light', 'light']);
  assert.ok(Math.abs(session.elapsed - 9) < 1e-8);
  const events = f.world.drainEvents();
  const attacks = events.filter(event => event.type === 'criticalStart' || event.type === 'attackStart' && event.combo);
  assert.deepEqual(attacks.map(event => event.kind), ['light', 'heavy', 'light', 'riposte']);
  assert.deepEqual(events.filter(event => event.type === 'comboCue' && !event.demonstration).map(event => event.button),
    ['light', 'light', 'light', 'heavy', 'heavy', 'heavy', 'light']);
  assert.equal(events.filter(event => event.type === 'comboStreak').length, 0);
});

test('the preview plays every equipped input sound in rhythm before any input window opens', () => {
  const f = fixture([], { grantStarterParts: true });
  const { chart } = f.begin();
  const cues = [];
  while (chart.elapsed + dt < chart.previewSeconds - 1e-8) {
    f.step();
    for (const event of f.world.drainEvents()) {
      if (event.type === 'comboCue') cues.push({ ...event, time: chart.elapsed });
    }
  }
  assert.equal(cues.length, 9);
  const scale = (chart.notes[1].demonstrationTime - chart.notes[0].demonstrationTime) /
    (chart.notes[1].time - chart.notes[0].time);
  for (const [index, cue] of cues.entries()) {
    assert.equal(cue.demonstration, true);
    assert.equal(cue.button, chart.notes[index].button);
    assert.ok(Math.abs(cue.time - chart.notes[index].demonstrationTime) <= dt + 1e-8);
    assert.ok(Math.abs(cue.time - cues[0].time - (chart.notes[index].time - chart.notes[0].time) * scale) <= dt + 1e-8);
  }
  assert.ok(chart.notes.every(note => note.result === null));
});

test('the circular gauge shows three differently divided parts and marks each input separately', () => {
  const f = fixture([], { grantStarterParts: true });
  const session = f.begin();
  const { doc } = createCombatFixture();
  const input = { device: 'keyboard' };
  const presentation = createComboGauge(doc, input);
  const { gauge } = presentation;
  const draw = (visible = true) => presentation.update(session, f.world.comboState.config, visible);
  const paths = () => gauge.children[0].children.filter(node => node.tagName === 'PATH');
  const presses = () => gauge.children[0].children.find(node => node.attributes.class === 'combo-presses').children;
  const buttons = () => gauge.children[0].children.filter(node => node.attributes['data-stage']);
  draw();
  const dividers = paths().filter(node => node.attributes.class.startsWith('combo-divider'));
  assert.deepEqual(dividers.map(node => node.attributes.class), Array(6).fill('combo-divider combo-split'));
  assert.ok(paths().every(node => !node.attributes.class.startsWith('combo-window')));
  assert.ok(paths().findLastIndex(node => node.attributes.class.startsWith('combo-segment')) <
    paths().findIndex(node => node.attributes.class.startsWith('combo-divider')));
  assert.deepEqual(session.chart.notes.map(note => note.duration), [0.75, 0.375, 0.375, 0.375, 0.75, 0.375, 0.375, 0.375, 0.75]);
  assert.deepEqual(buttons().map(node => node.textContent), ['J', 'J', 'J', 'K', 'K', 'K', 'J', 'J', 'J']);

  f.advance(session.chart.previewSeconds - 0.1);
  draw();
  assert.equal(paths().find(node => node.attributes.class === 'combo-playhead').attributes.visibility, 'hidden');
  f.step({ light: true });
  assert.equal(session.chart.notes[0].result, null);
  assert.equal(session.chart.presses.length, 0);
  f.advance(session.chart.notes[0].time + 0.04 - session.elapsed);
  draw();
  assert.match(buttons()[0].attributes.class, /\bactive\b/);
  f.step({ light: true });
  draw();
  assert.equal(presses()[0].attributes.class, 'combo-press success');
  assert.match(gauge.textContent, /入力済み/);
  f.step();
  f.step({ light: true });
  draw();
  assert.deepEqual(presses().map(node => node.attributes.class), Array(2).fill('combo-press failed'));
  assert.notEqual(presses()[0].attributes.d, presses()[1].attributes.d);
  assert.equal(buttons()[0].textContent, 'J ×');
  assert.equal(session.chart.results[0], null);
  f.advance(session.chart.notes[2].time + 0.05 - session.elapsed);
  input.device = 'gamepad';
  draw();
  assert.deepEqual(buttons().map(node => node.textContent), ['R1 ×', 'R1 ×', 'R1', 'R2', 'R2', 'R2', 'R1', 'R1', 'R1']);
  assert.match(gauge.textContent, /R1 を1回押す/);
  assert.equal(session.chart.results[0], null);
  f.advance(session.chart.notes[3].time + 0.05 - session.elapsed);
  draw();
  assert.match(gauge.textContent, /R2 を1回押す/);
  assert.equal(presses().length, 2);
  draw(false);
  assert.equal(gauge.hidden, true);
});

test('the entire section accepts one press and a boundary press belongs to the following section', () => {
  const f = fixture([], { grantStarterParts: true });
  const session = f.begin();
  const [first, second, third] = session.chart.notes;
  const advanceTo = (time, pressed = {}) => f.world.comboState.advanceInput(time - session.elapsed, pressed);
  advanceTo(second.time - 0.001, { light: true });
  assert.equal(first.result, null);
  assert.equal(first.firstPress.success, true);
  advanceTo(second.time, { light: true });
  assert.equal(first.result, true);
  assert.equal(second.result, null);
  assert.equal(second.firstPress.success, true);
  advanceTo(third.time);
  assert.equal(second.result, true);
  advanceTo(third.time + third.duration);
  assert.equal(third.result, false);
});

test('wrong buttons, simultaneous presses, and multiple presses in one tick invalidate their section', () => {
  const f = fixture([['guard_charge', 'shortShortLong', 'heavy']]);
  const session = f.begin();
  const notes = session.chart.notes.filter(note => note.stage === 0);
  assert.deepEqual(notes.map(note => note.button), Array(3).fill('heavy'));
  const advanceTo = (time, pressed, counts) => f.world.comboState.advanceInput(time - session.elapsed, pressed, counts);
  advanceTo(notes[0].time, { light: true });
  advanceTo(notes[0].time + 0.1, { heavy: true });
  advanceTo(notes[1].time, { light: true, heavy: true });
  advanceTo(notes[2].time, { heavy: true }, { heavy: 2 });
  assert.deepEqual(notes.map(note => note.result), [false, false, false]);
  assert.equal(session.chart.results[0], false);
  assert.equal(session.chart.presses.length, 6);
  assert.ok(session.chart.presses.every(press => !press.success));
});

test('one missed input blocks the whole part while both other parts can fire', () => {
  const parts = [['poison_strike'], ['followup'], ['stamina_return']];
  for (let stage = 0; stage < parts.length; stage++) {
    const f = fixture(parts);
    const { player } = f.world;
    player.stamina = 40;
    player.regenDelay = 100;
    const session = f.perform([], 0, [stage * 3 + 1]);
    const expected = parts.map((_, index) => index !== stage);
    assert.deepEqual(session.results, [...expected, true]);
    const events = f.world.drainEvents();
    assert.equal(events.filter(event => event.type === 'attackStart' && event.combo).length, 2);
    assert.equal(events.filter(event => event.type === 'criticalStart').length, 1);
    assert.equal(f.patch.poisonStacks(f.target), stage === 0 ? 0 : 1);
    assert.equal(events.filter(event => event.type === 'hit' && event.patch8Effect === 'followup').length, stage === 1 ? 0 : 1);
    assert.equal(player.stamina, stage === 2 ? 40 : 60);
  }
});

test('a single completed part triggers its strike and a critical while single-input slots do not qualify on their own', () => {
  const f = fixture([], { grantStarterParts: true });
  const session = f.perform([0, 2]);
  assert.deepEqual(session.results, [false, true, false, true]);
  const events = f.world.drainEvents();
  const attacks = events.filter(event => event.type === 'criticalStart' || event.type === 'attackStart' && event.combo);
  assert.deepEqual(attacks.map(event => event.kind), ['heavy', 'riposte']);
  assert.ok(events.some(event => event.id === f.target.id && event.comboFinisher && event.damage > 0));

  const g = fixture([['stamina_return']]);
  assert.deepEqual(g.perform([], 0, [1]).results, [false, true, true, false]);
  assert.equal(g.world.drainEvents().some(event => event.type === 'criticalStart'), false);
});

test('a missed part does not propagate, repeat only doubles the adjacent effect, and poison ticks expire', () => {
  const parts = [['repeat_next'], ['magic_a_twice'], ['poison_double']];
  for (const [missed, spells, stacks] of [[[], 4, 8], [[0], 2, 4], [[1], 0, 0], [[2], 4, 4]]) {
    const f = fixture(parts);
    const session = f.perform(missed);
    f.advance(1);
    assert.deepEqual(session.chart.results, [0, 1, 2].map(stage => !missed.includes(stage)));
    const events = f.world.drainEvents();
    assert.equal(events.filter(event => event.type === 'hit' && event.patch8Effect === 'magic_a_twice').length, spells);
    const activations = events.filter(event => event.type === 'patch8EffectActivated');
    assert.deepEqual(activations.map(event => [event.name, event.count]), [
      ...(!missed.includes(0) && spells ? [['2連', 1]] : []),
      ...(!missed.includes(2) ? [['毒増幅', 1]] : []),
      ...(spells ? [['魔法A 双発', spells / 2]] : [])
    ]);
    assert.equal(f.patch.poisonStacks(f.target), stacks);
    assert.equal(f.patch.poisonStacks(f.near), 0);
    f.advance(21);
    const dot = [...events, ...f.world.drainEvents()].filter(event => event.type === 'patch7Dot' && event.patch8);
    assert.equal(dot.reduce((total, event) => total + event.damage, 0), stacks * 100);
    assert.equal(f.patch.poisonStacks(f.target), 0);
  }
  const f = fixture([['repeat_next'], ['poison_double'], ['poison_strike']]);
  f.perform();
  assert.equal(f.patch.poisonStacks(f.target), 4);
});

test('held/wrong buttons do not count and uninstall during rehearsal restores the native combo', () => {
  const f = fixture();
  const session = f.begin();
  while (session.elapsed < session.chart.previewSeconds) f.step({ heavy: true });
  for (let index = 0; index < 24; index++) f.world.step(dt, { ...empty, held: { light: true } });
  assert.equal(session.chart.notes[0].result, false);
  const { comboState } = f.world;
  f.patch.uninstall();
  assert.equal(f.context.patch8, undefined);
  assert.equal(comboState.session, null);
  assert.equal(f.target.duration, Math.max(2.5, f.target.time));
  const native = f.begin(f.near);
  assert.deepEqual(native.sequence, ['heavy', 'heavy', 'heavy']);
  assert.equal(native.chart, undefined);
  const patch = installPatch8(f.context);
  comboState.finish('interrupted');
  patch.setEnabled(false);
  assert.equal(f.begin().chart, undefined);
  comboState.finish('interrupted');
  patch.setEnabled(true);
  assert.ok(f.begin().chart);
});

test('starter parts are owned and equipped on an empty save without replacing existing loadouts', () => {
  const options = { grantStarterParts: true };
  const f = fixture([], options);
  const parts = f.patch.items;
  assert.deepEqual(parts.map(part => part.effectId), ['repeat_next', 'magic_a_twice', 'poison_double']);
  assert.deepEqual(f.patch.slots, [1, 2, 3]);
  assert.deepEqual(f.patch.loadouts, [[1, 2, 3]]);
  assert.equal(f.begin().chart.notes.length, 9);

  assert.ok(f.patch.equip(0, null));
  f.patch.uninstall();
  const progression = new Progression(f.storage);
  const restored = installPatch8({ world: f.world, progression }, options);
  assert.deepEqual(restored.items, parts);
  assert.deepEqual(restored.loadouts, [[null, 2, 3]]);

  const existing = fixture([['guard_charge', 'even']], options);
  assert.deepEqual(existing.patch.items.map(part => part.effectId), ['guard_charge']);
  assert.deepEqual(existing.patch.slots, [1, null, null]);
  assert.equal(new Progression(existing.storage).data.comboParts.items[0].rhythmId, 'longShortShort');
});

test('old nine-slot saves keep the first loadout and all six spare parts for exchange', () => {
  const f = fixture([
    ['repeat_next', 'longShortShort', 'light'], ['magic_a_twice', 'shortLongShort', 'heavy'],
    ['poison_double', 'shortShortLong', 'light'], ['poison_strike'], ['followup'], ['stamina_return'],
    ['poise_break'], ['critical_power'], ['critical_drain']
  ]);
  f.patch.uninstall();
  const saved = new Progression(f.storage);
  saved.data.comboParts.followupSets = [{ slots: [4, 5, 6] }, { slots: [7, 8, 9] }];
  saved.data.comboParts.slots = [3, 1, null];
  saved.save();
  const patch = installPatch8({ world: f.world, progression: saved }, { grantStarterParts: true });
  assert.equal(patch.items.length, 9);
  assert.deepEqual(patch.loadouts, [[3, 1, null]]);
  assert.equal(saved.data.comboParts.followupSets, undefined);
  assert.equal(patch.equip(0, 4, 2), false);
  assert.equal(patch.equip(0, 2, 1), false);
  assert.equal(patch.equip(2, 4), true);
  assert.deepEqual(patch.loadouts, [[3, 1, 4]]);
  patch.uninstall();
  const restored = installPatch8({ world: f.world, progression: new Progression(f.storage) }, { grantStarterParts: true });
  assert.equal(restored.items.length, 9);
  assert.deepEqual(restored.loadouts, [[3, 1, 4]]);
});

test('a single parry reuses the same three slots for up to three rounds, then the next parry resets the chain', () => {
  const f = fixture([], { grantStarterParts: true }, { continuousCombos: true });
  const expected = ['2連', '魔法A 双発', '毒増幅'];
  const { comboState } = f.world;
  f.begin();
  for (const round of [1, 2, 3]) {
    const session = comboState.session;
    assert.equal(session.rhythmRound, round);
    assert.equal(session.loadouts.length, 1);
    assert.equal(session.chart.notes.length, 9);
    assert.deepEqual(session.chart.effects.map(effect => effect.name), expected);
    f.playRound(session);
    assert.ok(session.chart.notes.every(note => note.result === true));
  }
  assert.equal(comboState.session, null);
  const events = f.world.drainEvents();
  assert.deepEqual(events.filter(event => event.type === 'comboStart').map(event => event.round), [1, 2, 3]);
  assert.equal(events.filter(event => event.type === 'comboStreak').length, 2);
  assert.equal(events.filter(event => event.type === 'criticalStart').length, 3);
  assert.deepEqual(new Set(events.filter(event => event.type === 'patch8EffectActivated').map(event => event.name)),
    new Set(expected));
  assert.equal(f.begin().rhythmRound, 1);
});

test('a missed section prevents the next patched combo even when a partial finisher still lands', () => {
  const f = fixture([], { grantStarterParts: true }, { continuousCombos: true });
  f.playRound(f.begin());
  assert.equal(f.world.comboState.session.rhythmRound, 2);
  const second = f.playRound(f.world.comboState.session, [], 0, [4]);
  assert.deepEqual(second.results, [true, false, true, true]);
  assert.equal(f.world.comboState.session, null);
  const events = f.world.drainEvents();
  assert.deepEqual(events.filter(event => event.type === 'comboStart').map(event => event.round), [1, 2]);
  assert.equal(events.filter(event => event.type === 'criticalStart').length, 2);
});

test('lethal enchantment DoT during a strike carries a perfect rhythm combo into the next round', () => {
  const f = fixture([], { grantStarterParts: true }, { continuousCombos: true });
  f.patch.uninstall();
  const enchantments = installPatch7(f.context);
  installPatch8(f.context, { grantStarterParts: true });
  assert.equal(enchantments.collect(enchantments.spawnDrop('fire', f.world.player)), true);
  const session = f.begin();
  f.playInput(session);
  for (let i = 0; !enchantments.getStatus(f.target); i++) {
    assert.ok(i < 240);
    f.step();
  }
  assert.equal(session.phase, 'executing');
  assert.equal(f.world.player.state, 'attack');
  assert.ok(session.results.every(result => result === true));
  f.target.hp = 1;
  f.advance(enchantments.config.tickSeconds);

  assert.equal(f.target.state, 'dead');
  assert.equal(f.world.kills, 1);
  const next = f.world.comboState.session;
  assert.equal(next?.target.id, f.near.id);
  assert.equal(next.rhythmRound, 2);
  assert.equal(next.loadouts, session.loadouts);
  const events = f.world.drainEvents();
  assert.equal(events.filter(event => event.type === 'patch7Dot' && event.id === f.target.id && event.element === 'fire').length, 1);
  assert.equal(events.filter(event => event.type === 'death' && event.id === f.target.id).length, 1);
  assert.deepEqual(events.filter(event => event.type === 'comboStart').map(event => event.round), [1, 2]);
});

test('existing combo poison can kill before the first strike lands and still start the next round', () => {
  const f = fixture([['poison_strike']], {}, { continuousCombos: true });
  f.perform([1, 2]);
  assert.equal(f.patch.poisonStacks(f.target), 1);
  const session = f.begin();
  f.playInput(session);
  for (let i = 0; session.phase !== 'executing'; i++) {
    assert.ok(i < 240);
    f.step();
  }
  assert.equal(session.totals.size, 0);
  f.world.drainEvents();
  f.target.hp = 1;
  f.advance(0.2);

  assert.equal(f.target.state, 'dead');
  assert.equal(session.totals.size, 0);
  assert.equal(f.world.comboState.session?.target.id, f.near.id);
  assert.equal(f.world.comboState.session.rhythmRound, 2);
  const death = f.world.drainEvents().find(event => event.type === 'death' && event.id === f.target.id);
  assert.equal(death?.elementalDeath, 'poison');
});

test('a spare part replaces the selected slot after reordering and reloading', () => {
  const f = fixture([['repeat_next'], ['magic_a_twice'], ['poison_double'], ['poison_strike'], ['followup']]);
  for (const [index, id] of [[0, null], [1, null], [2, null], [1, 2], [0, 1], [2, 3], [2, 2]]) {
    assert.ok(f.patch.equip(index, id));
  }
  assert.deepEqual(f.patch.slots, [1, 3, 2]);

  f.patch.uninstall();
  const progression = new Progression(f.storage);
  const patch = installPatch8({ world: f.world, progression });
  assert.ok(patch.equip(0, 4));
  assert.deepEqual(patch.slots, [4, 3, 2]);
  assert.ok(patch.equip(1, 5));
  assert.deepEqual(patch.slots, [4, 5, 2]);
  assert.deepEqual(patch.items.map(part => part.id), [1, 2, 3, 4, 5]);
  assert.deepEqual(new Progression(f.storage).data.comboParts.slots, [4, 5, 2]);
});

test('a legacy loadout rejects replacements that exceed capacity', () => {
  const f = fixture([['stamina_return'], ['repeat_next'], ['guard_charge'], ['shockwave'], ['poison_strike']]);
  assert.equal(f.patch.equip(2, 4), false);
  assert.deepEqual(f.patch.slots, [1, 2, 3]);
  assert.deepEqual(new Progression(f.storage).data.comboParts.slots, [1, 2, 3]);
  assert.ok(f.patch.equip(1, 5));
  assert.deepEqual(f.patch.slots, [1, 5, 3]);
});

test('the playtest build uses all three starter rhythms in combat when an existing save has no equipped parts', () => {
  const f = fixture([['guard_charge', 'shortLongShort']]);
  assert.ok(f.patch.equip(0, null));
  f.patch.uninstall();
  const progression = new Progression(f.storage);
  const saved = JSON.stringify(progression.data.comboParts);
  const patch = installPatch8({ world: f.world, progression }, { grantStarterParts: true });
  const { chart } = f.begin();
  assert.deepEqual(chart.effects.map(effect => effect.name), ['2連', '魔法A 双発', '毒増幅']);
  assert.deepEqual(chart.notes.map(note => note.duration), [0.75, 0.375, 0.375, 0.375, 0.75, 0.375, 0.375, 0.375, 0.75]);
  assert.deepEqual(chart.notes.filter(note => note.section === 0).map(note => note.button), ['light', 'heavy', 'light']);
  assert.equal(JSON.stringify(progression.data.comboParts), saved);

  f.world.comboState.finish('interrupted');
  assert.ok(patch.equip(1, 1));
  const equipped = f.begin().chart;
  assert.deepEqual(equipped.notes.map(note => note.duration), [1.5, 0.375, 0.75, 0.375, 1.5]);
  assert.equal(equipped.effects[1].name, '備え');
});

test('by default each defeated enemy drops a combo part alongside its enchantment', () => {
  const f = fixture([['poison_strike']], { random: () => 0.9 });
  const enchantments = installPatch7(f.context, { random: () => 0.9 });
  f.target.x = 12;
  for (const enemy of [f.target, f.near]) {
    enemy.hp = 0;
    f.world.kill(enemy);
    f.world.kill(enemy);
  }
  assert.equal(f.patch.drops.length, 2);
  assert.equal(enchantments.drops.length, 2);
  const [part, enchantment] = [f.patch.drops[0], enchantments.drops[0]];
  assert.ok(Math.abs(part.x - enchantment.x) > enchantments.config.pickupRadius);
  assert.equal(part.z, enchantment.z);
});

test('drops of the same effect get independent rhythms and buttons that persist after collection and reload', () => {
  const random = [0, 0.1, 0.2, 0.1, 0, 0.4, 0.9, 0.1, 0, 0.9, 0.2];
  const f = fixture([], { dropChance: 1, random: () => random.shift() ?? 0.4 });
  f.target.hp = 0;
  f.world.kill(f.target);
  assert.deepEqual(f.patch.drops[0].part, { id: 1, effectId: 'repeat_next', rhythmId: 'longShortShort', button: 'light' });
  Object.assign(f.world.player, f.patch.drops[0]);
  f.advance(0.25);
  assert.equal(f.patch.items.length, 1);
  f.near.hp = 0;
  f.world.kill(f.near);
  f.far.hp = 0;
  f.world.kill(f.far);
  assert.equal(f.world.outcome, 'victory');
  assert.equal(f.patch.items.length, 3);
  assert.equal(f.patch.drops.length, 0);
  assert.ok(f.patch.equip(0, f.patch.items[0].id));
  const collected = f.patch.items;
  assert.deepEqual(collected.map(part => part.effectId), Array(3).fill('repeat_next'));
  assert.deepEqual(collected.map(part => part.rhythmId), ['longShortShort', 'shortLongShort', 'shortShortLong']);
  assert.deepEqual(collected.map(part => part.button), ['light', 'heavy', 'light']);
  f.patch.uninstall();
  const saved = new Progression(f.storage);
  const effects = { ...PATCH8_EFFECTS };
  delete effects.repeat_next;
  const loaded = installPatch8({ world: f.world, progression: saved }, { effects });
  assert.equal(loaded.slots[0], null);
  assert.deepEqual(loaded.items, collected);
  loaded.uninstall();
});

test('the thirty Summoner parts are exclusive to Summoners in normal drops and Wave shops', () => {
  let draw = 0;
  const f = fixture([], { random: () => draw });
  installPatch10_1(f.context, null);
  const summonerIds = Object.keys(PATCH8_SUMMONER_PARTS);
  assert.equal(summonerIds.length, 30);
  assert.equal(new Set(Object.values(PATCH8_SUMMONER_PARTS).map(part => part.name)).size, 30);

  const reset = (mode, playerMode) => f.world.reset({ mode, playerMode, encounter: 'group', progression: f.context.progression });
  const kill = enemy => {
    enemy.hp = 0;
    f.world.kill(enemy);
    return f.world.drainEvents().find(event => event.type === 'patch8Drop')?.part.effectId;
  };

  reset('normal', 'summoner');
  const choices = f.patch.waveDropOptions;
  const firstSummonerPart = choices.findIndex(choice => choice.group === 'summoning');
  assert.ok(firstSummonerPart >= 0);
  draw = (firstSummonerPart + 0.5) / choices.length;
  assert.ok(summonerIds.includes(kill(f.world.live()[0])));

  reset('normal', 'normal');
  assert.ok(f.patch.waveDropOptions.every(choice => !summonerIds.includes(choice.id)));
  const ordinaryDrop = kill(f.world.live()[0]);
  assert.ok(ordinaryDrop && !summonerIds.includes(ordinaryDrop));

  for (const group of new Set(f.patch.waveDropOptions.map(choice => choice.group))) {
    assert.ok(f.patch.setWaveDropGroupEnabled(group, false));
  }
  reset('wave', 'normal');
  assert.equal(kill(f.world.live()[0]), undefined);
  assert.deepEqual(f.patch.waveShop.offers, []);

  const offers = summonerIds.map((_, index) => {
    draw = (index + 0.5) / summonerIds.length;
    reset('wave', 'summoner');
    assert.equal(kill(f.world.live()[0]), undefined);
    return f.patch.waveShop.offers[0].effectId;
  });
  assert.deepEqual(new Set(offers), new Set(summonerIds));
});

test('patch7 fire coexists with stacked combo poison, and a poison kill credits one drop and reward', () => {
  const f = fixture([['poison_strike']], { dropChance: 1, random: () => 0.5 });
  f.patch.uninstall();
  const patch7 = installPatch7(f.context);
  const patch8 = installPatch8(f.context, { dropChance: 1, random: () => 0.5 });
  f.perform([1, 2]);
  f.advance(0.05);
  patch7.collect(patch7.spawnDrop('fire', f.world.player));
  f.world.emit('hit', f.target, { from: f.world.player.id, damage: 1 });
  assert.equal(patch8.poisonStacks(f.target), 1);
  assert.equal(patch7.getStatus(f.target).element, 'fire');
  f.target.hp = 1;
  f.advance(1);
  const deaths = f.world.drainEvents().filter(event => event.type === 'death' && event.id === f.target.id);
  assert.equal(deaths.length, 1);
  assert.equal(deaths[0].elementalDeath, 'poison');
  assert.equal(f.world.kills, 1);
  assert.equal(patch8.drops.length, 1);
});

test('Wave gold is collected once by contact or on clear, and the shop pauses spawning until closed', () => {
  const f = fixture([], { grantStarterParts: true, random: () => 0 });
  const { world, patch, context } = f;
  world.reset({ mode: 'wave', waveStage: 2, progression: context.progression });
  world.aiFrozen = true;
  const [first, second] = world.live();
  first.hp = 0;
  world.kill(first);
  const [drop] = patch.drops;
  assert.equal(drop.gold, 10);
  assert.equal(drop.part, undefined);
  assert.equal(patch.waveShop, null);
  Object.assign(world.player, { x: drop.x, y: drop.y, z: drop.z });
  f.advance(0.25);
  assert.equal(patch.gold, 10);
  second.hp = 0;
  world.kill(second);
  assert.equal(patch.waveShop.earned, 20);
  assert.equal(patch.gold, 20);
  assert.deepEqual(patch.drops, []);
  const clock = world.clock;
  world.spawnWave();
  f.advance(1);
  assert.equal(world.clock, clock);
  assert.equal(world.wave, 1);
  assert.equal(world.live().length, 0);
  const [offer] = patch.waveShop.offers;
  assert.equal(offer.cost, 2);
  assert.equal(patch.buyWavePart(offer.id, 1), false);
  assert.equal(patch.buyWavePart(offer.id, 3), false);
  assert.equal(patch.gold, 20);
  assert.equal(patch.buyWavePart(offer.id, 0), true);
  assert.equal(patch.buyWavePart(offer.id, 0), false);
  assert.deepEqual(patch.slots, [offer.id, 2, 3]);
  assert.ok(patch.upgradeWavePart(0));
  assert.equal(patch.gold, 0);
  assert.equal(patch.upgradeWavePart(0), false);
  assert.equal(patch.buyWavePart(patch.waveShop.offers[0].id, 0), false);
  assert.ok(patch.swapWavePart(1, 0));
  assert.ok(patch.unequipWavePart(0));
  assert.ok(patch.swapWavePart(offer.id, 0));
  assert.equal(patch.waveShop.slots[0].bonus, 20);
  assert.ok(patch.closeWaveShop());
  assert.equal(patch.upgradeWavePart(0), false);
  f.step();
  assert.equal(world.wave, 2);
  const saved = new Progression(f.storage).data.comboParts;
  assert.equal(saved.gold, 0);
  assert.deepEqual(saved.slots, patch.slots);
  assert.equal(saved.items.find(part => part.id === offer.id).level, 2);
});

test('Wave shop precedes the difficulty portals and final results, with capped upgrades', () => {
  const f = fixture([], { grantStarterParts: true });
  const { world, patch, context } = f;
  context.scene = { yaw: 0 };
  const difficulty = installPatch9(context);
  world.reset({ mode: 'wave', progression: context.progression });
  world.aiFrozen = true;
  Object.assign(world.player, { x: 0, z: 0 });
  for (let wave = 1; wave <= 7; wave++) {
    for (const enemy of world.live()) {
      enemy.hp = 0;
      world.kill(enemy);
    }
    f.step();
    assert.equal(patch.waveShop.wave, wave);
    assert.equal(patch.waveShop.final, wave === 7);
    assert.equal(difficulty.choosing, false);
    if (wave === 3) {
      assert.ok(patch.upgradeWavePart(2));
      assert.ok(patch.upgradeWavePart(2));
    }
    if (wave === 7) {
      assert.equal(patch.waveShop.slots[2].bonus, 40);
      assert.equal(patch.upgradeWavePart(2), false);
    }
    patch.closeWaveShop();
    f.step();
    if (wave === 3) {
      assert.ok(difficulty.choosing);
      Object.assign(world.player, { x: 1.75, z: 4 });
      f.step();
    }
  }
  assert.equal(world.outcome, 'victory');
  assert.equal(new Progression(f.storage).data.comboParts.gold, 100);
});

test('part upgrades boost the right basic strike even if an earlier stage missed', () => {
  const damage = upgraded => {
    const f = fixture([['stamina_return'], ['guard_charge']]);
    f.world.reset({ mode: 'wave', progression: f.context.progression });
    const [enemy] = f.world.live();
    enemy.hp = 0;
    f.world.kill(enemy);
    if (upgraded) assert.ok(f.patch.upgradeWavePart(1));
    f.world.reset({ encounter: 'group', weapon: 'sword', progression: f.context.progression });
    f.world.aiFrozen = true;
    const [target] = f.world.live();
    Object.assign(target, { x: 0, z: 2, angle: Math.PI, hp: 20000, maxHp: 20000 });
    f.playRound(f.begin(target), [0, 2]);
    return f.world.drainEvents().filter(e => e.type === 'hit' && e.combo && !e.comboSplash).map(e => e.damage);
  };
  const base = damage(false);
  const boosted = damage(true);
  assert.ok(base[0] > 0 && base[1] > 0);
  assert.equal(boosted[0], Math.round(base[0] * 1.2));
  assert.equal(boosted[1], base[1]);
});

test('wave exclusions default to none, affect future shops, and survive a reload', () => {
  const f = fixture([], { random: () => 0 });
  const choices = f.patch.waveDropOptions;
  assert.equal(choices.length, Object.keys(PATCH8_EFFECTS).length);
  assert.ok(choices.every(choice => choice.enabled));
  for (const { id } of choices) f.patch.setWaveDropEnabled(id, id === 'fire_chain');

  const firstKill = (mode, progression = f.context.progression) => {
    f.world.reset({ mode, encounter: 'group', progression });
    const [enemy] = f.world.enemies;
    enemy.hp = 0;
    f.world.kill(enemy);
  };
  firstKill('wave');
  assert.deepEqual(f.patch.waveShop.offers.map(part => part.effectId), ['fire_chain']);
  const exported = JSON.parse(f.patch.exportWaveDropTable());
  assert.equal(exported.version, 1);
  assert.equal(exported.drawMode, 'without-replacement');
  assert.deepEqual(exported.entries, f.patch.waveDropOptions);
  assert.deepEqual(exported.entries.filter(choice => choice.enabled).map(choice => choice.id), ['fire_chain']);
  f.patch.setWaveDropEnabled('fire_chain', false);
  assert.deepEqual(f.patch.waveShop.offers.map(part => part.effectId), ['fire_chain']);
  f.patch.closeWaveShop();
  f.step();
  const [nextEnemy] = f.world.live();
  nextEnemy.hp = 0;
  f.world.kill(nextEnemy);
  assert.deepEqual(f.patch.waveShop.offers, []);

  f.patch.uninstall();
  const progression = new Progression(f.storage);
  const restored = installPatch8({ world: f.world, progression }, { random: () => 0 });
  assert.ok(restored.waveDropOptions.every(choice => !choice.enabled));
  firstKill('wave', progression);
  assert.deepEqual(restored.waveShop.offers, []);
  assert.ok(restored.waveShop.gold > 0);
  firstKill('normal', progression);
  assert.deepEqual(restored.drops.map(drop => drop.part.effectId), ['repeat_next']);
  restored.setWaveDropEnabled('poison_strike', true);
  firstKill('wave', progression);
  assert.deepEqual(restored.waveShop.offers.map(part => part.effectId), ['poison_strike']);
});

test('wave shops draw each enabled effect once per cycle and use edits on the next wave', () => {
  let random = 0.99;
  const f = fixture([], { random: () => random });
  const { progression } = f.context;
  const effects = ['repeat_next', 'magic_a_twice', 'poison_strike', 'followup', 'shockwave', 'lifesteal'];
  for (const { id } of f.patch.waveDropOptions) f.patch.setWaveDropEnabled(id, effects.includes(id));
  const start = () => f.world.reset({ mode: 'wave', progression });
  const clearWave = () => {
    for (const enemy of f.world.live()) {
      enemy.hp = 0;
      f.world.kill(enemy);
    }
    const offers = f.patch.waveShop.offers.map(part => part.effectId);
    f.patch.closeWaveShop();
    f.step();
    return offers;
  };

  start();
  const first = clearWave();
  assert.deepEqual(first, ['lifesteal', 'shockwave', 'followup']);
  f.patch.setWaveDropEnabled('magic_a_twice', false);
  f.patch.setWaveDropEnabled('poison_double', true);
  assert.equal(f.world.wave, 2);
  const second = clearWave();
  assert.deepEqual(second, ['poison_strike', 'poison_double', 'repeat_next']);
  assert.equal(f.world.wave, 3);
  f.patch.setWaveDropEnabled('lifesteal', false);
  random = 0;
  const third = clearWave();
  assert.notEqual(third[0], second.at(-1));
  const fourth = clearWave();
  assert.equal(new Set([...third, ...fourth.slice(0, 2)]).size, 5);
  assert.equal(new Set(fourth).size, 3);

  start();
  assert.deepEqual(clearWave(), ['repeat_next', 'poison_double', 'poison_strike']);
});

test('bulk wave switches isolate any new drop group and preserve individual overrides after reload', () => {
  const f = fixture([], { random: () => 0 });
  const groups = { blaze: 5, venom: 5, execution: 5, rhythm: 5, ground: 10, cadence: 3, echo: 3, formation: 3, legacy: 17 };
  const { progression } = f.context;
  for (const [group, count] of Object.entries(groups)) {
    assert.equal(f.patch.waveDropOptions.filter(choice => choice.group === group && choice.enabled).length, count);
    assert.ok(f.patch.setWaveDropGroupEnabled(group, false));
  }
  for (const group of Object.keys(groups).filter(id => id !== 'legacy')) {
    assert.ok(f.patch.setWaveDropGroupEnabled(group, true));
    f.world.reset({ mode: 'wave', progression });
    const [enemy] = f.world.enemies;
    enemy.hp = 0;
    f.world.kill(enemy);
    assert.equal(f.patch.waveShop.offers.length, 3);
    for (const offer of f.patch.waveShop.offers) assert.equal(PATCH8_EFFECTS[offer.effectId].dropGroup, group);
    f.patch.setWaveDropGroupEnabled(group, false);
  }
  f.patch.setWaveDropGroupEnabled('blaze', true);
  f.patch.setWaveDropEnabled('blaze_seed', false);
  f.patch.uninstall();
  const restored = installPatch8({ world: f.world, progression: new Progression(f.storage) });
  assert.deepEqual(restored.waveDropOptions.filter(choice => choice.enabled).map(choice => choice.id), [
    'blaze_brand', 'blaze_spread', 'blaze_caustic', 'blaze_release'
  ]);
});

test('each of the twenty linked parts powers resonance and shares its mark with another enemy', () => {
  const baseline = fixture([['ground_resonance']]);
  baseline.perform([1, 2]);
  baseline.advance(1);
  const resonanceDamage = f => f.world.drainEvents().find(event =>
    event.type === 'hit' && event.patch8Effect === 'ground_resonance' && event.id === f.target.id
  )?.damage;
  const base = resonanceDamage(baseline);
  for (const [id, effect] of Object.entries(PATCH8_LINK_PARTS)) {
    const f = fixture([[id], ['ground_resonance']]);
    f.perform([2]);
    f.advance(1);
    assert.ok(f.patch.marksOn(f.target)[effect.dropGroup], id);
    assert.ok(f.patch.marksOn(f.near)[effect.dropGroup], id);
    assert.ok(resonanceDamage(f) > base, id);
  }
});

test('all ten ground effects deploy by stage success and expire before the next encounter', () => {
  for (const [id, effect] of Object.entries(PATCH8_EFFECTS)) {
    if (effect.dropGroup !== 'ground') continue;
    const f = fixture([[id]]);
    f.perform([1, 2]);
    assert.ok(f.patch.groundFields.some(field => field.id === id), id);
    const before = f.target.hp;
    f.advance(1.25);
    assert.ok(f.target.hp < before, id);
    f.advance(4.5);
    assert.deepEqual(f.patch.groundFields, [], id);
  }
});

test('floor attacks stay at the cast position and lightning is stronger where different floors overlap', () => {
  const f = fixture([['ground_execution']]);
  f.perform([1, 2]);
  const [field] = f.patch.groundFields;
  Object.assign(f.target, { x: 8, z: 8 });
  Object.assign(f.near, { x: 8, z: 6 });
  const before = f.target.hp;
  f.advance(0.95);
  assert.equal(f.target.hp, before);
  f.world.drainEvents();
  Object.assign(f.near, { x: field.x, z: field.z });
  assert.deepEqual(f.patch.groundFields, [field]);
  f.advance(0.95);
  assert.ok(f.world.drainEvents().some(event => event.type === 'hit' &&
    event.patch8Effect === 'ground_execution' && event.id === f.near.id));

  const firstPulse = parts => {
    const g = fixture(parts);
    g.perform(parts.length === 1 ? [1, 2] : [2]);
    g.advance(0.9);
    return g.world.drainEvents().find(event =>
      event.type === 'hit' && event.patch8Effect === 'ground_conductor' && event.id === g.target.id
    ).damage;
  };
  const standalone = firstPulse([['ground_conductor']]);
  assert.equal(firstPulse([['ground_conductor'], ['ground_conductor']]), standalone);
  assert.ok(firstPulse([['ground_resonance'], ['ground_conductor']]) > standalone);
});

test('cadence attacks use the button and number of preceding stages that landed', () => {
  const damage = (firstButton, secondButton, missedStages = []) => {
    const f = fixture([
      ['cadence_same', 'single', firstButton], ['cadence_switch', 'single', secondButton], ['cadence_finish']
    ]);
    assert.deepEqual(f.patch.slots, [1, 2, 3]);
    f.perform(missedStages);
    return Object.fromEntries(f.world.drainEvents().filter(event => event.type === 'hit' && event.patch8Effect)
      .map(event => [event.patch8Effect, event.damage]));
  };
  assert.deepEqual(damage('light', 'heavy'), { cadence_same: 3, cadence_switch: 6, cadence_finish: 9 });
  assert.deepEqual(damage('light', 'light'), { cadence_same: 3, cadence_switch: 3, cadence_finish: 9 });
  assert.deepEqual(damage('light', 'heavy', [0]), { cadence_switch: 3, cadence_finish: 6 });
  assert.deepEqual(damage('light', 'heavy', [0, 1]), { cadence_finish: 4 });

  const f = fixture([['cadence_same', 'single', 'light']]);
  assert.ok(f.patch.equip(1, 1));
  f.perform();
  const hit = f.world.drainEvents().find(event => event.type === 'hit' && event.patch8Effect === 'cadence_same');
  assert.equal(hit.damage, 6);
});

test('echo attacks resolve once before the finisher and are strengthened by amplifying and releasing in order', () => {
  const seed = ['echo_seed'];
  const amplify = ['echo_amplify'];
  const release = ['echo_release'];
  const hits = (parts, missedStages) => {
    const f = fixture(parts);
    f.perform(missedStages);
    return f.world.drainEvents().filter(event => event.type === 'hit' && event.id === f.target.id);
  };
  const combined = hits([seed, amplify, release]);
  assert.deepEqual(combined.map(event => event.patch8Effect ?? (event.comboFinisher ? 'finisher' : 'basic')),
    ['basic', 'basic', 'basic', 'echo_seed', 'echo_amplify', 'echo_release', 'finisher']);
  assert.deepEqual(combined.filter(event => event.patch8Effect).map(event => event.damage), [7, 3, 7]);
  assert.deepEqual(hits([amplify, seed, release]).filter(event => event.patch8Effect).map(event => event.damage), [3, 5, 7]);
  assert.deepEqual(hits([seed, amplify, release], [2]).filter(event => event.patch8Effect).map(event => event.damage), [7, 3]);
  assert.deepEqual(hits([release, seed, amplify]).filter(event => event.patch8Effect).map(event => event.damage), [4, 7, 3]);
  assert.deepEqual(hits([['repeat_next'], seed, amplify]).filter(event => event.patch8Effect).map(event => event.damage), [7, 7, 3]);
});

test('interrupting a combo discards stored echoes before the next parry', () => {
  const f = fixture([['echo_seed']]);
  const session = f.begin();
  for (const note of session.chart.notes) {
    while (session.elapsed + dt + 1e-8 < note.time) f.step();
    f.step({ [note.button]: true });
  }
  for (let i = 0; !session.patch8?.echoes.length; i++) {
    assert.ok(i < 400);
    f.step();
  }
  f.world.comboState.finish('interrupted');
  f.advance(1);
  assert.ok(!f.world.drainEvents().some(event => event.patch8Effect === 'echo_seed'));
  f.perform([1, 2]);
  assert.equal(f.world.drainEvents().filter(event => event.patch8Effect === 'echo_seed').length, 1);
});

test('formation attacks pick the nearest enemy in each direction and sweep only their confirmed targets', () => {
  const f = fixture([['formation_pierce'], ['formation_flank'], ['formation_sweep']]);
  Object.assign(f.near, { x: 0.3, z: 4.5 });
  Object.assign(f.far, { x: -2, z: 2 });
  const right = actor('hollow', 1.4, 2, { hp: 20000 });
  const fartherRight = actor('hollow', 2.8, 2, { hp: 20000 });
  const fartherRear = actor('hollow', 0, 5.8, { hp: 20000 });
  const inFront = actor('hollow', 0, -0.4, { hp: 20000 });
  f.world.enemies.push(right, fartherRight, fartherRear, inFront);
  f.perform();
  const events = f.world.drainEvents();
  const targets = effectId => events.filter(event => event.type === 'hit' && event.patch8Effect === effectId)
    .map(event => [event.id, event.damage]);
  assert.deepEqual(targets('formation_pierce'), [[f.target.id, 3], [f.near.id, 5]]);
  assert.deepEqual(targets('formation_flank'), [[f.target.id, 3], [f.far.id, 4], [right.id, 4]]);
  assert.deepEqual(targets('formation_sweep'), [[f.target.id, 4], [right.id, 7], [f.far.id, 7], [f.near.id, 7]]);
});

test('additional attacks, poise, recovery and the one-use damage reduction resolve in combat', () => {
  const f = fixture([['followup'], ['shockwave'], ['poise_break']]);
  Object.assign(f.target, { poise: 133, maxPoise: 133 });
  f.perform();
  const events = f.world.drainEvents();
  assert.equal(events.filter(event => event.patch8Effect === 'followup' && event.id === f.target.id).length, 1);
  assert.equal(events.filter(event => event.patch8Effect === 'shockwave' && event.id === f.near.id).length, 1);
  assert.equal(events.some(event => event.patch8Effect === 'shockwave' && event.id === f.far.id), false);
  assert.equal(f.target.poise, 3);

  const g = fixture([['lifesteal'], ['stamina_return'], ['guard_charge']]);
  const player = g.world.player;
  player.hp = 60;
  player.stamina = 40;
  player.regenDelay = 100;
  g.perform();
  const first = g.world.drainEvents().find(event => event.type === 'hit' && event.id === g.target.id && event.combo);
  assert.equal(player.hp, 60 + Math.round(first.damage * 0.25));
  assert.equal(player.stamina, 60);
  g.advance(1.6);
  const attack = { ar: 20, poise: 0, bleed: 0, kind: 'light' };
  const before = player.hp;
  g.world.hit(g.near, player, attack);
  const after = player.hp;
  g.world.hit(g.near, player, attack);
  assert.ok(before > after && after > player.hp);
  assert.equal(before - after, Math.round((after - player.hp) * 0.75));
});

test('fire execution checks health after the basic hit and deals a single fire hit', () => {
  for (const [hp, expectedHits] of [[69, 1], [120, 0]]) {
    const f = fixture([['fire_execute']]);
    Object.assign(f.target, { hp, maxHp: 150 });
    f.perform([1, 2]);
    const events = f.world.drainEvents();
    const hits = events.filter(event => event.type === 'hit' && event.patch8Effect === 'fire_execute');
    assert.equal(hits.length, expectedHits);
    if (hits.length) {
      assert.equal(hits[0].damageType, 'fire');
      assert.equal(hits[0].damage, f.world.weaponAR(f.world.player));
    }
    assert.equal(events.filter(event => event.type === 'element' && event.patch8 && event.element === 'fire').length, expectedHits);
    assert.equal(f.patch.poisonStacks(f.target), 0);
  }
});

test('a lethal combo fire hit preserves the fire death effect through the combo finish', () => {
  for (const [hp, element] of [[35, 'fire'], [40, undefined]]) {
    const f = fixture([['fire_execute']]);
    Object.assign(f.target, { hp, maxHp: 150 });
    f.perform([1, 2]);
    const events = f.world.drainEvents();
    const deaths = events.filter(event => event.type === 'death');
    assert.deepEqual(deaths.map(event => [event.id, event.elementalDeath]), [[f.target.id, element]]);
    assert.equal(f.world.kills, 1);
    if (element === 'fire') {
      const baseHit = events.find(event => event.type === 'hit' && event.id === f.target.id);
      assert.deepEqual(f.patch.damageByEffect, { fire_execute: hp - baseHit.damage });
    }
  }
});

test('chain fire measures range from each enemy and does not return to the original target', () => {
  const f = fixture([['fire_chain']]);
  Object.assign(f.near, { x: 2.5, z: 2 });
  Object.assign(f.far, { x: 5, z: 2 });
  f.perform([1, 2]);
  const hits = f.world.drainEvents().filter(event => event.type === 'hit' && event.patch8Effect === 'fire_chain');
  assert.deepEqual(hits.map(event => [event.id, event.damageType]), [[f.near.id, 'fire'], [f.far.id, 'fire']]);
  assert.deepEqual(f.patch.damageByEffect, { fire_chain: hits[0].damage + hits[1].damage });
});

test('part damage adds up over repeated combos and Wave transitions until the run is reset', () => {
  const f = fixture([['followup']]);
  const { world, context } = f;
  const start = () => world.reset({ mode: 'wave', weapon: 'sword', progression: context.progression });
  start();
  world.aiFrozen = true;
  let total = 0;
  for (let wave = 1; wave <= 2; wave++) {
    assert.equal(world.wave, wave);
    const [target] = world.live();
    Object.assign(target, { x: world.player.x, z: world.player.z + 2, angle: Math.PI, hp: 20000, maxHp: 20000 });
    f.playRound(f.begin(target), [1, 2]);
    const followup = world.drainEvents().find(event => event.type === 'hit' && event.patch8Effect === 'followup');
    assert.ok(followup.damage > 0);
    total += followup.damage;
    assert.deepEqual(f.patch.damageByEffect, { followup: total });
    target.hp = 0;
    world.kill(target);
    f.patch.closeWaveShop();
    f.step();
  }
  start();
  assert.deepEqual(f.patch.damageByEffect, {});
});

test('part damage display updates each named total and removes old rows after a reset', () => {
  const f = fixture([['followup'], ['poison_strike']]);
  const { doc } = createCombatFixture();
  const display = createPartDamageDisplay(doc, doc.getElementById('hud'), id => PATCH8_EFFECTS[id].name);
  const panel = doc.getElementById('patch8-part-damage');
  const cells = () => panel.children[1].children.map(node => node.textContent);
  const update = (visible = true) => display.update(new Map(Object.entries(f.patch.damageByEffect)), visible);
  assert.equal(panel.hidden, true);
  f.perform([2]);
  update();
  const { followup, poison_strike: poison } = f.patch.damageByEffect;
  assert.equal(panel.hidden, false);
  assert.deepEqual(cells(), ['追撃', followup.toLocaleString(), '毒牙', poison.toLocaleString()]);
  f.advance(1);
  update();
  assert.deepEqual(cells(), ['追撃', followup.toLocaleString(), '毒牙', (poison + 5).toLocaleString()]);
  update(false);
  assert.equal(panel.hidden, true);
  f.world.reset({ progression: f.context.progression });
  update();
  assert.deepEqual(cells(), []);
  assert.equal(panel.hidden, true);
});

test('repeated fire charges boost separate direct hits, expire, and clear when the patch is disabled', () => {
  const hit = f => {
    const before = f.far.hp;
    f.world.hit(f.world.player, f.far, { ar: 10, poise: 0, kind: 'light' });
    return before - f.far.hp;
  };
  const f = fixture([['repeat_next'], ['fire_charge']]);
  f.perform([2]);
  const before = f.patch.damageByEffect.fire_charge;
  assert.deepEqual([hit(f), hit(f), hit(f)], [15, 10, 10]);
  assert.deepEqual(f.patch.damageByEffect, { fire_charge: before + 5 });
  for (const end of [
    g => g.advance(8.1),
    g => { g.patch.setEnabled(false); g.patch.setEnabled(true); }
  ]) {
    const g = fixture([['repeat_next'], ['fire_charge']]);
    g.perform([2]);
    end(g);
    assert.equal(hit(g), 10);
  }
});

function landRiposte(f, target = f.far) {
  f.world.drainEvents();
  assert.equal(f.world.startCritical(f.world.player, target, 'riposte'), true);
  f.advance(2.7);
  return f.world.drainEvents().find(event => event.type === 'hit' && event.id === target.id && event.critical);
}

test('single-use critical buffs apply to the automatic finisher, not its lead-in or splash targets', () => {
  const baseline = fixture();
  baseline.perform();
  const damage = f => f.world.drainEvents().filter(event => event.type === 'hit' && event.id === f.target.id);
  const base = damage(baseline).map(event => event.damage);
  const f = fixture([['critical_power'], ['critical_drain']]);
  f.world.player.hp = 40;
  f.perform();
  const boosted = Math.round(base.at(-1) * 1.6);
  assert.deepEqual(damage(f).map(event => event.damage), [...base.slice(0, -1), boosted]);
  assert.deepEqual(f.patch.damageByEffect, { critical_power: boosted - base.at(-1) });
  assert.equal(f.world.player.hp, 40 + Math.round(boosted * 0.4));
  assert.equal(landRiposte(f).damage, landRiposte(baseline).damage);
  assert.equal(f.world.player.hp, 40 + Math.round(boosted * 0.4));
});

test('a low-health enemy only heals for damage actually dealt, and a repeated charge lasts two ripostes', () => {
  const f = fixture([['repeat_next'], ['critical_drain']]);
  f.world.player.hp = 30;
  f.perform([2]);
  const finisher = f.world.drainEvents().find(event => event.id === f.target.id && event.comboFinisher);
  const afterCombo = 30 + Math.round(finisher.damage * 0.4);
  assert.equal(f.world.player.hp, afterCombo);
  f.far.hp = 5;
  assert.ok(landRiposte(f).damage > 5);
  assert.equal(f.world.player.hp, afterCombo + 2);
  assert.ok(landRiposte(f, f.near).damage > 0);
  assert.equal(f.world.player.hp, afterCombo + 2);
});

test('timed critical effects apply repeatedly and expire even with charges unspent', () => {
  const base = landRiposte(fixture()).damage;
  const f = fixture([['critical_stance'], ['critical_momentum']]);
  const { player } = f.world;
  player.stamina = 30;
  player.regenDelay = 100;
  f.perform([2]);
  assert.equal(player.stamina, 60);
  for (const [target, stamina] of [[f.near, 90], [f.far, Math.min(player.maxStamina, 120)]]) {
    assert.equal(landRiposte(f, target).damage, Math.round(base * 1.25));
    assert.equal(player.stamina, stamina);
  }
  f.advance(12.1);
  assert.equal(landRiposte(f).damage, base);
  assert.equal(player.stamina, Math.min(player.maxStamina, 120));
});
