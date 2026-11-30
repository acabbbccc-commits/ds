import assert from 'node:assert/strict';
import { test } from 'node:test';
import { installPatch8_2, PATCH8_2_EFFECTS } from '../patch8_2.js';
import { installPatch10_1 } from '../patch10_1.js';
import { CombatWorld } from '../src/combat/world.js';
import { Progression } from '../src/core/progression.js';
import { BOSS_PATTERNS } from '../src/data/witch.js';

const DT = 1 / 120;
const idle = { move: { x: 0, y: 0 }, held: {}, released: {} };
const effectIds = Object.keys(PATCH8_2_EFFECTS);
const magicEvents = (events, type, id) => events.filter(event => event.type === type && event.patch8Effect === id);

function fixture(ids = [], { playerMode, mode, random, buttons = [] } = {}) {
  const saved = new Map();
  const storage = { getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value) };
  const progression = new Progression(storage);
  const items = ids.map((effectId, index) => ({
    id: index + 1, effectId, rhythmId: 'longShortShort', button: buttons[index] ?? 'light'
  }));
  if (items.length) progression.data.comboParts = { items, slots: items.map(item => item.id) };
  const settings = { weapon: 'sword', encounter: 'group', progression, playerMode, mode, combo: { continuousCombos: false } };
  const world = new CombatWorld(settings);
  const context = { world, progression, mode: 'play' };
  const patch = installPatch8_2(context, { random });
  if (playerMode === 'summoner') {
    installPatch10_1(context);
    world.reset(settings);
    assert.equal(world.player.summonerPlayer, true);
  }
  if (playerMode === 'witch') world.player.witchPlayer = true;
  world.aiFrozen = true;
  const [target, near, far] = world.enemies;
  Object.assign(target, { x: 0, z: 2, angle: Math.PI, hp: 20000, maxHp: 20000 });
  if (near) Object.assign(near, { x: 2, z: 2, hp: 20000, maxHp: 20000 });
  if (far) Object.assign(far, { x: 9, z: 9, hp: 20000, maxHp: 20000 });
  const step = (pressed = {}) => world.step(DT, { ...idle, pressed });
  function until(condition) {
    for (let ticks = 0; !condition(); ticks++) {
      assert.ok(ticks < 1800, 'combat reached the expected state');
      step();
    }
  }
  function advance(seconds) {
    for (let tick = 0; tick < Math.ceil(seconds / DT); tick++) step();
  }
  function playInput(missed = []) {
    world.setState(target, 'parried', 2.5, { parriedBy: world.player.id });
    const session = world.comboState.session;
    for (const note of session.chart.notes) {
      until(() => session.elapsed + DT + 1e-8 >= note.time);
      if (!missed.includes(note.stage)) step({ [note.button]: true });
    }
    return session;
  }
  function play(missed) {
    const session = playInput(missed);
    until(() => world.comboState.session !== session);
    advance(1.5);
    return world.drainEvents();
  }
  return { world, context, patch, target, near, far, until, advance, playInput, play, reload: () => new Progression(storage) };
}

test('all thirty magic combo parts deal magic damage and cover all ten spell patterns', () => {
  assert.equal(effectIds.length, 30);
  const patterns = new Map();
  for (const id of effectIds) {
    const f = fixture([id]);
    const events = f.play([1, 2]);
    const pattern = magicEvents(events, 'bossAttack', id)[0]?.pattern;
    assert.ok(pattern, id);
    patterns.set(pattern, (patterns.get(pattern) ?? 0) + 1);
    const impacts = magicEvents(events, 'hit', id);
    assert.ok(impacts.some(event => event.id === f.target.id), id);
    assert.ok(impacts.every(event => event.damageType === 'magic' && event.damage > 0), id);
    assert.ok(events.some(event => event.type === 'hit' && event.combo && !event.comboFinisher), id);
    assert.ok(events.some(event => event.type === 'hit' && event.comboFinisher), id);
  }
  assert.deepEqual(patterns, new Map(BOSS_PATTERNS.map(({ id }) => [id, 3])));
});

test('one successful strike triggers both elements of a hybrid spell for normal, witch and summoner players', () => {
  const id = 'witch_thunder_bridge';
  const results = [];
  for (const playerMode of ['normal', 'witch', 'summoner']) {
    const f = fixture([id], { playerMode });
    const events = f.play([1, 2]);
    assert.deepEqual(magicEvents(events, 'bossAttack', id).map(event => event.pattern), ['thunder', 'prism']);
    const hits = magicEvents(events, 'hit', id);
    assert.equal(hits.length, 2);
    assert.ok(hits.every(event => event.id === f.target.id));
    const sequence = events.filter(event => event.type === 'hit' && event.id === f.target.id)
      .map(event => event.patch8Effect ?? (event.comboFinisher ? 'finisher' : 'base'));
    assert.deepEqual(sequence, ['base', id, id, 'finisher']);
    results.push(hits.map(event => event.damage));
  }
  assert.deepEqual(results, [[10, 4], [10, 4], [10, 4]]);

  const failed = fixture([id]).play([0]);
  assert.ok(failed.some(event => event.type === 'hit' && event.combo));
  assert.equal(magicEvents(failed, 'bossAttack', id).length, 0);
  assert.equal(magicEvents(failed, 'hit', id).length, 0);
});

test('magic parts share marks with other parts and a repeated effect doubles its cast', () => {
  const frost = 'witch_frost_shatter';
  const unmarked = fixture([frost]).play([1, 2]);
  assert.deepEqual(magicEvents(unmarked, 'bossAttack', frost).map(event => event.pattern), ['frost']);
  const f = fixture(['witch_frost_needles', frost]);
  const marked = f.play([2]);
  assert.deepEqual(magicEvents(marked, 'bossAttack', frost).map(event => event.pattern), ['frost', 'hammer']);
  assert.equal(magicEvents(marked, 'hit', frost).length, 2);
  assert.equal(f.patch.marksOn(f.target).execution, undefined);

  const star = 'witch_astral_mark';
  const repeated = fixture(['repeat_next', star]).play([2]);
  assert.equal(magicEvents(repeated, 'hit', star).length, 2);
  const seekers = 'witch_astral_seekers';
  const paired = fixture([star, seekers]).play([2]);
  assert.equal(magicEvents(paired, 'hit', seekers).length, 4);
});

test('astral and lotus synergy parts spend marks supplied by earlier parts', () => {
  const astral = 'witch_astral_transmute';
  const marked = fixture(['rhythm_seed', astral]);
  marked.play([2]);
  assert.deepEqual(marked.patch.marksOn(marked.target), { rhythm: 1, execution: 1 });
  const reversed = fixture([astral, 'rhythm_seed']);
  reversed.play([2]);
  assert.deepEqual(reversed.patch.marksOn(reversed.target), { rhythm: 2 });

  const lotus = 'witch_lotus_venom';
  const amplified = fixture(['blaze_seed', lotus, 'poison_double']);
  amplified.play();
  assert.equal(amplified.patch.marksOn(amplified.target).blaze, 1);
  assert.equal(amplified.patch.poisonStacks(amplified.target), 2);
  const pairedMarks = fixture(['blaze_seed', 'venom_seed', lotus]);
  pairedMarks.play();
  assert.equal(pairedMarks.patch.poisonStacks(pairedMarks.target), 3);
  const noFire = fixture(['venom_seed', lotus]);
  noFire.play([2]);
  assert.equal(noFire.patch.poisonStacks(noFire.target), 0);
});

test('frost powers stored echoes and hammer uses accumulated poise damage', () => {
  const frost = 'witch_frost_echo';
  const laterEcho = fixture([frost, 'echo_seed']).play([2]);
  const storedEcho = fixture(['echo_seed', frost]).play([2]);
  assert.ok(magicEvents(storedEcho, 'hit', 'echo_seed')[0].damage > magicEvents(laterEcho, 'hit', 'echo_seed')[0].damage);

  const hammer = 'witch_hammer_pressure';
  const base = magicEvents(fixture([hammer, 'poise_break']).play([2]), 'hit', hammer)[0].damage;
  const boosted = fixture(['poise_break', hammer]);
  const session = boosted.playInput([2]);
  boosted.until(() => boosted.world.comboState.session !== session);
  assert.ok(magicEvents(boosted.world.drainEvents(), 'hit', hammer)[0].damage > base);
  assert.equal(session.patch8.poiseDamage, 30);
});

test('thunder gets an overlap bonus and mark from a different field type', () => {
  const id = 'witch_thunder_convergence';
  const repeated = fixture(['repeat_next', id]);
  const repeatedDamage = magicEvents(repeated.play([2]), 'hit', id)
    .filter(event => event.id === repeated.target.id).map(event => event.damage);
  assert.equal(repeatedDamage.length, 2);
  assert.equal(repeatedDamage[0], repeatedDamage[1]);
  assert.equal(repeated.patch.marksOn(repeated.target).rhythm, undefined);

  const overlapping = fixture(['ground_venom_pool', id]);
  const boosted = magicEvents(overlapping.play([2]), 'hit', id).find(event => event.id === overlapping.target.id);
  assert.ok(boosted.damage > repeatedDamage[0]);
  assert.equal(overlapping.patch.marksOn(overlapping.target).rhythm, 1);
});

test('eclipse spreads combo poison while scythe turns it into healing at the finisher', () => {
  const eclipse = 'witch_eclipse_contagion';
  const marked = fixture(['venom_seed', eclipse]);
  assert.deepEqual(magicEvents(marked.play([2]), 'hit', eclipse).map(event => event.id), [marked.target.id]);
  const poisoned = fixture(['poison_strike', eclipse, 'poison_double']);
  assert.deepEqual(magicEvents(poisoned.play(), 'hit', eclipse).map(event => event.id), [poisoned.target.id, poisoned.near.id]);
  assert.equal(poisoned.patch.poisonStacks(poisoned.near), 2);

  const scythe = 'witch_scythe_reaping';
  const clean = fixture(['venom_seed', scythe]);
  clean.world.player.hp = 30;
  clean.play([2]);
  assert.equal(clean.world.player.hp, 30);

  const healing = fixture(['poison_strike', scythe]);
  healing.world.player.hp = 30;
  const events = healing.play([2]);
  const finisher = events.find(event => event.id === healing.target.id && event.comboFinisher);
  assert.ok(finisher.damage > 0);
  assert.equal(healing.world.player.hp, 30 + Math.round(finisher.damage * 0.2));
});

test('spiral trades a rhythm mark for stamina when consecutive hits use different buttons', () => {
  const ids = ['witch_astral_mark', 'witch_spiral_offbeat'];
  const sameButton = fixture(ids);
  const switched = fixture(ids, { buttons: ['light', 'heavy'] });
  for (const f of [sameButton, switched]) {
    Object.assign(f.world.player, { stamina: 30, regenDelay: 100 });
    f.play([2]);
  }
  assert.equal(sameButton.patch.marksOn(sameButton.target).rhythm, 1);
  assert.equal(switched.patch.marksOn(switched.target).rhythm, undefined);
  assert.equal(switched.world.player.stamina, sameButton.world.player.stamina + 12);
});

test('prism copies missing marks and lance follows confirmed formation hits', () => {
  const prism = 'witch_prism_imprint';
  const spread = fixture(['blaze_spread', 'witch_astral_mark', prism]);
  assert.deepEqual(magicEvents(spread.play(), 'hit', prism).map(event => event.id), [spread.target.id, spread.near.id]);
  assert.deepEqual(spread.patch.marksOn(spread.near), { blaze: 1, rhythm: 1 });
  assert.deepEqual(spread.patch.marksOn(spread.target), { blaze: 1, rhythm: 1 });

  const lance = 'witch_lance_pin';
  const linked = fixture(['formation_flank', lance]);
  Object.assign(linked.far, { x: 2.5, z: 2 });
  assert.deepEqual(magicEvents(linked.play([2]), 'hit', lance).map(event => event.id), [linked.target.id, linked.near.id]);
  assert.equal(linked.patch.marksOn(linked.near).execution, 1);
  assert.equal(linked.patch.marksOn(linked.far).execution, undefined);
});

test('delayed magic hits the marked location, waits during pause and clears on interruption', () => {
  const id = 'witch_thunder_sigil';
  const f = fixture([id]);
  f.playInput([1, 2]);
  f.until(() => f.patch.groundFields.length === 1);
  const [field] = f.patch.groundFields;
  f.context.mode = 'pause';
  f.advance(0.8);
  assert.equal(magicEvents(f.world.drainEvents(), 'hit', id).length, 0);
  assert.deepEqual(f.patch.groundFields, [field]);
  f.context.mode = 'play';
  Object.assign(f.target, { x: 8, z: 8 });
  Object.assign(f.near, { x: field.x, z: field.z });
  f.advance(0.7);
  assert.deepEqual(magicEvents(f.world.drainEvents(), 'hit', id).map(event => event.id), [f.near.id]);
  assert.equal(f.patch.marksOn(f.near).rhythm, 1);

  const cancelled = fixture([id]);
  cancelled.playInput([1, 2]);
  cancelled.until(() => cancelled.patch.groundFields.length === 1);
  cancelled.world.comboState.finish('interrupted');
  assert.deepEqual(cancelled.patch.groundFields, []);
  cancelled.advance(1);
  assert.equal(magicEvents(cancelled.world.drainEvents(), 'bossAttack', id).length, 0);
});

test('magic drops join the normal and wave pools and can be picked up, equipped and reloaded', () => {
  const normal = fixture([], { random: () => 1 });
  const expected = effectIds.at(-1);
  normal.target.hp = 0;
  normal.world.kill(normal.target);
  const [drop] = normal.patch.drops;
  assert.equal(drop.part.effectId, expected);
  Object.assign(normal.world.player, { x: drop.x, y: drop.y, z: drop.z });
  normal.advance(0.25);
  assert.ok(normal.patch.equip(0, drop.part.id));
  assert.deepEqual(normal.reload().data.comboParts.items, [drop.part]);
  const reload = installPatch8_2({ world: new CombatWorld(), progression: normal.reload() });
  assert.equal(reload.slots[0], drop.part.id);

  const wave = fixture([], { mode: 'wave', random: () => 0 });
  const entries = wave.patch.waveDropOptions;
  const magic = entries.filter(({ group }) => group === 'magicCombo');
  assert.deepEqual(magic.map(entry => entry.id), effectIds);
  assert.ok(magic.every(entry => entry.enabled && entry.groupName === '魔法コンボ'));
  assert.ok(wave.patch.setWaveDropGroupEnabled('magicCombo', false));
  assert.ok(wave.patch.setWaveDropEnabled(expected, true));
  for (const { id, group } of entries) {
    if (group !== 'magicCombo') wave.patch.setWaveDropEnabled(id, false);
  }
  wave.world.live()[0].hp = 0;
  wave.world.kill(wave.world.enemies[0]);
  assert.deepEqual(wave.patch.drops.map(item => item.part.effectId), [expected]);
  assert.deepEqual(JSON.parse(wave.patch.exportWaveDropTable()).entries.filter(entry => entry.enabled).map(entry => entry.id), [expected]);
});
