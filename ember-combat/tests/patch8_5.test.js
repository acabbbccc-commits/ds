import assert from 'node:assert/strict';
import { test } from 'node:test';
import { installPatch7 } from '../patch7.js';
import { installPatch8_4 } from '../patch8_4.js';
import { installPatch8_5 } from '../patch8_5.js';
import { launchProjectile } from '../src/combat/knight-combat.js';
import { CombatWorld } from '../src/combat/world.js';
import { Progression } from '../src/core/progression.js';
import { FixedStepSimulation, SIMULATION_STEP_SECONDS } from '../src/core/simulation.js';
import { HUD } from '../src/ui/hud.js';
import { createComboGauge } from '../src/ui/combo-gauge.js';
import { createCombatFixture } from './helpers/combat.js';

test('each part damage appears once as a colored number and the latest combo total stays by the HUD', t => {
  const elements = new Set();
  const originalDocument = globalThis.document;
  t.after(() => { globalThis.document = originalDocument; });
  globalThis.document = {
    getElementById: id => id === 'damage-numbers' ? { append: el => elements.add(el) } : null,
    createElement() {
      return {
        className: '', style: {},
        remove() { elements.delete(this); }
      };
    }
  };

  const progression = new Progression({ getItem: () => null, setItem() {} });
  progression.data.comboParts = {
    items: [{ id: 1, effectId: 'followup', secondaryEffectId: 'cadence_same', rhythmId: 'single', button: 'light' }],
    slots: [1, null, null]
  };
  const world = new CombatWorld({
    weapon: 'sword', encounter: 'group', progression, combo: { continuousCombos: false }
  });
  const { doc } = createCombatFixture();
  const hud = Object.assign(Object.create(HUD.prototype), {
    numbers: [],
    comboGauge: createComboGauge(doc),
    update(_dt, currentWorld, _scene, active) {
      this.comboGauge.update(currentWorld.comboState.session, currentWorld.comboState.config, active);
    },
    reset() { elements.clear(); this.numbers = []; }
  });
  const readout = doc.getElementById('combo-damage-readout');
  assert.equal(readout.hidden, true);
  const context = { world, hud, progression };
  installPatch7(context);
  installPatch8_4(context);
  installPatch8_5(context);
  world.aiFrozen = true;
  const [target, nearby] = world.enemies;
  Object.assign(world.player, { x: 0, z: 0, angle: 0 });
  Object.assign(target, { x: 0, z: 2, hp: 10000, maxHp: 10000 });
  Object.assign(nearby, { x: 2, z: 1, hp: 10000, maxHp: 10000 });

  const final = new Map();
  const parts = new Map();
  function drain() {
    for (const event of world.drainEvents()) {
      const before = hud.numbers.length;
      hud.event(event, world);
      if (event.type === 'comboProgress') {
        hud.update(0, world, null);
        assert.equal(event.id, target.id);
        assert.equal(hud.numbers.length, before);
        assert.equal(readout.children[1].textContent, event.total.toLocaleString());
        assert.equal(readout.children[2].textContent, `${event.hits} HIT`);
      }
      if (event.type === 'patch8PartDamage') {
        const popup = hud.numbers.at(-1);
        assert.equal(hud.numbers.length, before + 1);
        assert.equal(popup.el.textContent, event.damage.toLocaleString());
        assert.equal(popup.el.style.color, event.color);
        parts.set(event.effectId, popup);
      }
      if (event.type === 'comboTotal' || event.type === 'hit' && event.patch8Effect) {
        assert.equal(hud.numbers.length, before);
      }
      if (event.type === 'comboTotal') final.set(event.id, event);
    }
  }

  world.setState(target, 'parried', 2.5, { parriedBy: world.player.id });
  const { session } = world.comboState;
  const dt = 1 / 120;
  const step = (pressed = {}) => {
    world.step(dt, { move: { x: 0, y: 0 }, held: {}, released: {}, pressed });
    drain();
  };
  for (const note of session.chart.notes) {
    while (session.elapsed + dt + 1e-8 < note.time) step();
    step({ [note.button]: true });
  }
  for (let ticks = 0; world.comboState.session === session; ticks++) {
    assert.ok(ticks < 2000);
    step();
  }

  const followup = parts.get('followup');
  const cadence = parts.get('cadence_same');
  assert.notEqual(followup.el.style.color, cadence.el.style.color);
  assert.notDeepEqual([followup.offsetX, followup.offsetY], [cadence.offsetX, cadence.offsetY]);
  assert.ok(final.has(nearby.id));
  hud.update(0, world, null);
  assert.equal(hud.comboGauge.gauge.hidden, true);
  assert.equal(readout.hidden, false);
  assert.equal(readout.children[1].textContent, final.get(target.id).damage.toLocaleString());
  hud.update(3, world, null, false);
  assert.equal(readout.hidden, true);
  hud.update(0, world, null, true);
  assert.equal(readout.hidden, false);
  hud.update(3, world, null, true);
  assert.equal(readout.hidden, true);

  for (const element of ['poison', 'fire']) {
    world.emit('patch7Dot', target, { damage: 3, element });
    drain();
    const dot = hud.numbers.at(-1).el;
    assert.equal(Number(dot.textContent), 3);
    assert.ok(dot.className.includes(`patch7-${element}`));
  }
  world.emit('hit', target, { damage: 20, from: world.player.id });
  drain();
  assert.equal(Number(hud.numbers.at(-1).el.textContent), 20);
  assert.equal(readout.hidden, true);
});

function createComboInputFixture({ rhythm = true, ...comboOptions } = {}) {
  const progression = new Progression({ getItem: () => null, setItem() {} });
  const { world, doc } = createCombatFixture({
    weapon: 'sword', encounter: 'group', progression, combo: { continuousCombos: false, ...comboOptions }
  });
  const hud = { comboGauge: createComboGauge(doc) };
  const scene = { cameraRig: { frames: 0, update() { this.frames++; } } };
  const context = { world, hud, scene, progression };
  if (rhythm) installPatch8_4(context);
  installPatch8_5(context);
  Object.assign(world.player, { x: 0, z: 0, angle: 0, hp: world.player.maxHp - 20 });
  const [target, bystander] = world.enemies;
  Object.assign(target, { x: 0, z: 2, hp: 10000, maxHp: 10000 });
  Object.assign(bystander, { x: 3, z: 1, angle: 0 });
  world.setState(target, 'parried', 2.5, { parriedBy: world.player.id });
  return { world, hud, scene, target, bystander };
}

test('the default rehearsal and combo input freeze combat until execution begins', () => {
  const { world, scene, target, bystander } = createComboInputFixture();
  const { session } = world.comboState;
  const { chart } = session;
  assert.equal(session.phase, 'preview');
  assert.ok(chart.previewSeconds > 0);
  world.setState(bystander, 'stagger', 0.5);
  launchProjectile(world, bystander, { projectile: 'arrow', projectileSpeed: 9 });
  const [projectile] = world.projectiles;
  const snapshot = () => ({
    clock: world.clock,
    player: { x: world.player.x, z: world.player.z, state: world.player.state, stamina: world.player.stamina },
    weapon: world.player.weapon,
    shield: world.player.shield,
    flasks: world.flasks,
    lock: world.lock?.id,
    targetTime: target.time,
    bystander: { x: bystander.x, z: bystander.z, state: bystander.state, time: bystander.time },
    projectile: { x: projectile.x, z: projectile.z, age: projectile.age }
  });
  const before = snapshot();
  const otherInput = {
    move: { x: 1, y: 0 }, camera: { x: 1, y: 0 },
    pressed: { dodge: true, heal: true, lock: true, parry: true, weaponNext: true, shieldNext: true },
    held: { guard: true, dodge: true }, released: { dodge: true }
  };
  const dt = SIMULATION_STEP_SECONDS;
  const simulation = new FixedStepSimulation();
  const step = (attackPressCounts = {}) => simulation.advance(dt, { ...otherInput, attackPressCounts }, 1,
    (seconds, frame) => world.step(seconds, frame));
  const approach = time => {
    for (let ticks = 0; session.elapsed + dt + 1e-8 < time; ticks++) {
      assert.ok(ticks < 1200);
      step();
    }
  };

  approach(chart.notes[0].time);
  assert.equal(session.phase, 'preview');
  assert.deepEqual(snapshot(), before);
  scene.cameraRig.update();
  assert.equal(scene.cameraRig.frames, 0);
  assert.deepEqual(world.drainEvents().filter(event => event.type === 'comboCue').map(event => event.demonstration),
    chart.notes.map(() => true));

  for (const [index, note] of chart.notes.entries()) {
    approach(note.time);
    step({ [note.button]: 1 });
    assert.equal(chart.presses.length, index + 1);
  }
  assert.equal(session.phase, 'segments');
  assert.deepEqual(snapshot(), before);
  approach(chart.previewSeconds + chart.inputSeconds);
  step();
  assert.equal(session.phase, 'executing');
  assert.ok(chart.results.every(Boolean));
  for (let ticks = 0; world.clock === before.clock; ticks++) {
    assert.ok(ticks < 30);
    world.step(dt);
  }
  assert.ok(bystander.time > before.bystander.time);
  assert.ok(projectile.age > before.projectile.age);
  scene.cameraRig.update();
  assert.equal(scene.cameraRig.frames, 1);
});

for (const rhythm of [true, false]) {
  test(`disabling the demonstration accepts the first input immediately (${rhythm ? 'rhythm' : 'native'})`, () => {
    const { world, hud } = createComboInputFixture({ rhythm, showDemonstration: false });
    const { session, config } = world.comboState;
    assert.equal(Boolean(session.chart), rhythm);
    assert.equal(session.phase, 'segments');
    assert.equal((session.chart ?? session).previewSeconds, 0);
    hud.comboGauge.update(session, config, true);
    assert.equal(hud.comboGauge.gauge.hidden, false);

    const [button] = session.sequence;
    assert.equal(world.step(SIMULATION_STEP_SECONDS, { pressed: { [button]: true } }), true);
    const cues = world.drainEvents().filter(event => event.type === 'comboCue');
    assert.deepEqual(cues.map(event => [event.button, event.demonstration]), [[button, false]]);
    assert.equal(session.chart ? session.chart.presses[0]?.success : session.results[0], true);
    assert.equal(world.clock, 0);
  });
}
