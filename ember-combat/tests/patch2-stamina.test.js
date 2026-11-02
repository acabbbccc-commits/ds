import { test } from 'node:test';
import assert from 'node:assert/strict';
import { actor } from '../src/combat/world.js';
import { PARRY } from '../src/data/combat.js';
import { Progression } from '../src/core/progression.js';
import { ParryGauge } from '../src/ui/parry-gauge.js';
import { createPatch2Fixture } from './helpers/patch2.js';
const STEP = 1 / 120;
const emptyInput = {
  move: {
    x: 0,
    y: 0
  },
  held: {},
  pressed: {},
  released: {}
};

function testWave(context, options = {}) {
  const fixture = createPatch2Fixture(options);
  context.after(fixture.remove);
  fixture.variants[0].click();
  fixture.world.aiFrozen = true;
  return fixture;
}
test('the four Black Knight light hits are funded at their preparation boundaries', context => {
  const {world} = testWave(context);
  world.enemies = [];
  const player = world.player;
  player.stamina = 1000;
  assert.equal(world.startMove(player, 'blackKnight.combo'), true);
  const execution = player.data;
  assert.equal(player.stamina, 965);
  assert.equal(execution.cost, 140);
  assert.equal(execution.ar, 65);
  for (let hitIndex = 1; hitIndex < execution.windows.length; hitIndex++) {
    const boundary = execution.windows[hitIndex].poseStart;
    world.updateActor(player, boundary - player.time);
    assert.equal(execution.patch2Stamina.paid, hitIndex + 1);
    assert.equal(player.stamina, 1000 - 35 * (hitIndex + 1));
  }
});
test('an unfunded combo stage never enters its preparation or produces a later hit', context => {
  const {world} = testWave(context);
  world.enemies = [];
  const player = world.player;
  player.stamina = 1000;
  world.startMove(player, 'blackKnight.combo');
  const execution = player.data;
  const unpaidBoundary = execution.windows[1].poseStart;
  player.stamina = 34;
  world.updateActor(player, unpaidBoundary);
  assert.equal(player.state, 'idle');
  assert.equal(player.stamina, 34);
  assert.equal(execution.windows.length, 1);
  assert.equal(execution.cost, 35);
  assert.equal(execution.duration, unpaidBoundary);
  assert.equal(world.drainEvents().filter(event => event.type === 'hit').length, 0);
});
test('one long tick charges every crossed combo boundary once', context => {
  const {world} = testWave(context);
  world.enemies = [];
  const player = world.player;
  player.stamina = 1000;
  world.startMove(player, 'blackKnight.combo');
  const execution = player.data;
  world.updateActor(player, execution.windows[3].poseStart);
  assert.equal(execution.patch2Stamina.paid, 4);
  assert.equal(player.stamina, 860);
  world.updateActor(player, STEP);
  assert.equal(player.stamina, 860);
});
for (const [stamina, stunned] of [[28,true], [28.0001,false]]) {
  test(`the 20% stun boundary at ${ stamina } stamina is ${ stunned ? 'inclusive' : 'not crossed' }`, context => {
    const {world} = testWave(context);
    world.player.stamina = stamina;
    world.spend(world.player, 0);
    assert.equal(world.player.patch2StunRemaining > 0, stunned);
  });
}
test('stun blocks movement and equipment but permits a free parry and target change', context => {
  const {world} = testWave(context);
  const player = world.player;
  const original = {
    x: player.x,
    z: player.z,
    weapon: player.weapon,
    flasks: world.flasks
  };
  player.stamina = 0;
  world.controls({
    move: {
      x: 1,
      y: 1
    },
    held: {
      guard: true,
      dodge: true
    },
    pressed: {
      light: true,
      heal: true,
      weaponNext: true,
      lock: true
    },
    released: {}
  }, 0.1, 0);
  assert.deepEqual({
    x: player.x,
    z: player.z,
    weapon: player.weapon,
    flasks: world.flasks
  }, original);
  assert.equal(player.guard, false);
  assert.ok(world.lock);
  assert.equal(world.startParry(player), true);
  assert.equal(player.state, 'parry');
  assert.equal(player.stamina, 0);
});
test('stun expires during hitstop and recovers immediately without an extra delay', context => {
  const {world} = testWave(context);
  const player = world.player;
  player.stamina = 28;
  world.spend(player, 0);
  world.hitstop = 10;
  world.step(1, emptyInput);
  world.step(1, emptyInput);
  assert.equal(player.stamina, 28);
  world.step(1, emptyInput);
  assert.equal(player.patch2StunRemaining, 0);
  assert.equal(player.regenDelay, 0);
  world.step(0.5, emptyInput);
  assert.equal(player.stamina, 50.5);
  const events = world.drainEvents();
  assert.equal(events.filter(event => event.type === 'stunStarted').length, 1);
  assert.equal(events.filter(event => event.type === 'stunEnded').length, 1);
});
test('a stun parry reserves a free riposte through the installed approach assist', context => {
  const {world} = testWave(context, { assist: true });
  const player = world.player;
  const target = actor('hollow', 0, 1, {
    angle: Math.PI,
    hp: 9999,
    maxHp: 9999
  });
  Object.assign(player, {
    x: 0,
    z: 0,
    angle: 0,
    stamina: 0
  });
  world.enemies = [target];
  assert.equal(world.startParry(player), true);
  world.updateActor(player, PARRY.start + STEP);
  assert.equal(world.hit(target, player, {
    ar: 95,
    poise: 20,
    kind: 'light',
    bleed: 0
  }), true);
  assert.equal(target.state, 'parried');
  world.hitstop = 0;
  world.controls({
    ...emptyInput,
    pressed: { light: true }
  }, STEP, 0);
  for (let tick = 0; tick < 120 && player.state !== 'critical'; tick++) {
    world.step(STEP, emptyInput, 0);
  }
  assert.equal(player.state, 'critical');
  assert.equal(player.data.kind, 'riposte');
  assert.equal(player.data.target, target);
  assert.equal(target.state, 'victim');
  assert.equal(player.stamina, 0);
});
test('endurance and the favor ring apply once and uninstall restores the unpatched maximum', context => {
  const {world, remove} = testWave(context);
  const progression = new Progression();
  progression.data.attributes.endurance = 2;
  progression.data.ring = 'favor';
  world.reset({
    weapon: 'blackKnightSword',
    mode: 'wave',
    progression
  });
  assert.equal(world.player.maxStamina, 180);
  world.equip(world.player, { weapon: 'sword' });
  assert.equal(world.player.maxStamina, 180);
  remove();
  assert.equal(world.player.maxStamina, 126);
});
test('the real parry gauge forecasts at zero stamina without changing actual stamina', context => {
  const {world, doc} = testWave(context);
  const player = world.player;
  Object.assign(player, {
    x: 0,
    z: 1.4,
    angle: Math.PI,
    stamina: 0
  });
  const enemy = actor('blackKnight', 0, 0, { angle: 0 });
  world.enemies = [enemy];
  world.startBlackKnightAttack(enemy, 'combo');
  world.spend(player, 0);
  const node = () => ({
    setAttribute() {
    },
    textContent: ''
  });
  const gauge = Object.assign(Object.create(ParryGauge.prototype), {
    el: {
      hidden: true,
      dataset: {},
      classList: {
        toggle() {
        }
      }
    },
    options: { parryGauge: true },
    label: node(),
    hint: node(),
    pointer: node(),
    segments: Array.from({ length: 96 }, node)
  });
  gauge.update(world, true);
  assert.equal(gauge.el.hidden, false);
  assert.equal(player.stamina, 0);
  const stunGauge = doc.getElementById('patch2-stun-gauge');
  assert.equal(stunGauge.hidden, false);
  assert.equal(stunGauge.attributes['aria-valuenow'], '3.00');
  gauge.options.parryGauge = false;
  gauge.update(world, true);
  assert.equal(gauge.el.hidden, true);
  assert.equal(stunGauge.hidden, false);
});
test('the DPS report toggles through its real callback and uninstall removes all presentation nodes', context => {
  const {doc, waveButtons, remove} = testWave(context);
  const button = doc.getElementById('patch2-dps-button');
  const report = doc.getElementById('patch2-dps-report');
  assert.equal(report.hidden, true);
  button.click();
  assert.equal(report.hidden, false);
  assert.equal(button.attributes['aria-expanded'], 'true');
  button.click();
  assert.equal(report.hidden, true);
  button.focus();
  remove();
  assert.equal(waveButtons.length, 4);
  assert.equal(doc.activeElement, waveButtons[0]);
  for (const id of ['patch2-information', 'patch2-information-style', 'patch2-stun-gauge', 'patch2-wave-panel']) {
    assert.equal(doc.getElementById(id), undefined);
  }
});
