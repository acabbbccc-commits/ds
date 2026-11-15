import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installPatch6 } from '../patch6.js';
import { createCombatFixture } from './helpers/combat.js';

const dt = 1 / 120;
const empty = { move: { x: 0, y: 0 }, pressed: {}, held: {}, released: {} };

function setup() {
  const { world, doc } = createCombatFixture();
  world.reset({ encounter: 'group', weapon: 'sword' });
  world.aiFrozen = true;
  const p = world.player, [target, near, far] = world.enemies;
  Object.assign(p, { x: 0, y: 0, z: 0, angle: 0 });
  Object.assign(target, { x: 0, y: 0, z: 2, angle: Math.PI, hp: 1000000, maxHp: 1000000 });
  Object.assign(near, { x: 9, z: 9, hp: 1000000, maxHp: 1000000 });
  Object.assign(far, { x: -9, z: -9 });
  const context = { world, document: doc, mode: 'play' };
  const patch = installPatch6(context, { random: () => 0.2 });
  world.setState(target, 'parried', 2.6, { parriedBy: p.id });
  const step = (pressed = {}) => world.step(dt, { ...empty, pressed }, 0);
  const until = time => {
    for (let i = 0; patch.session?.elapsed + dt / 2 < time; i++) { assert.ok(i < 1000); step(); }
  };
  const finishRound = (failures = []) => {
    const current = patch.session;
    for (let i = 0; i < current.sequence.length; i++) {
      until(1.5 + i * current.segmentSeconds + 0.03);
      const button = failures.includes(i) ? current.sequence[i] === 'light' ? 'heavy' : 'light' : current.sequence[i];
      step({ [button]: true });
    }
    until(1.5 + current.sequence.length * current.segmentSeconds + 0.03);
    step({ light: true });
    for (let i = 0; patch.session === current; i++) { assert.ok(i < 2500); step(); }
    return current;
  };
  return { world, doc, context, patch, target, near, far, step, until, finishRound };
}

test('three, four and five segments chain automatically, preserving 1.5 seconds of inner input and stopping before six', () => {
  const f = setup();
  for (const count of [3,4,5]) {
    assert.equal(f.patch.session.sequence.length, count);
    assert.equal(f.patch.session.results.length, count + 1);
    assert.equal(f.patch.session.segmentSeconds, 1.5 / count);
    assert.equal(f.world.invulnerable(f.world.player), true);
    const completed = f.finishRound();
    assert.equal(completed.hits, count + 1);
    assert.equal(completed.finalCritical, true);
  }
  assert.equal(f.patch.session, null);
  assert.ok(f.target.hp > 0);
  const events = f.world.drainEvents();
  assert.equal(events.filter(e => e.type === 'comboStart').length, 3);
  assert.equal(events.filter(e => e.type === 'criticalStart').length, 3);
  assert.equal(events.filter(e => e.type === 'attackStart' && e.combo).length, 12);
  assert.equal(events.filter(e => e.type === 'hit' && e.id === f.target.id).length, 15);
  assert.deepEqual(events.filter(e => e.type === 'comboTotal').map(e => e.hits), [4,5,6]);
});

test('the next target is selected after deferred deaths and only from nearby living enemies', () => {
  const f = setup();
  f.target.hp = 1;
  Object.assign(f.near, { x: 2, z: 1 });
  f.finishRound();
  assert.equal(f.target.hp, 0);
  assert.equal(f.target.state, 'dead');
  assert.equal(f.patch.session.target, f.near);
  assert.equal(f.patch.session.sequence.length, 4);
  const g = setup();
  g.target.hp = 1;
  g.finishRound();
  assert.equal(g.patch.session, null);
  assert.ok(g.near.hp > 0);
});

test('partial success stops the streak even if nearby enemies survive', () => {
  const f = setup();
  const completed = f.finishRound([0,1]);
  assert.equal(completed.hits, 2);
  assert.equal(f.patch.session, null);
  assert.equal(f.world.events.filter(e => e.type === 'comboSuccess' || e.type === 'comboStreak').length, 0);
  const count = f.world.events.filter(e => e.type === 'attackStart').length;
  for (let i = 0; i < 600; i++) f.step();
  assert.equal(f.patch.session, null);
  assert.equal(f.world.events.filter(e => e.type === 'attackStart').length, count);
});

test('invulnerability bridges completion, deferred deaths and follow-up creation without a vulnerable callback', () => {
  const f = setup();
  f.target.hp = 1;
  Object.assign(f.near, { x: 2, z: 1 });
  const player = f.world.player, hp = player.hp, original = f.world.emit;
  const checked = [];
  f.world.emit = function(type, ...args) {
    if (['comboTotal','comboEnd','death','comboStreak','comboStart'].includes(type)) {
      checked.push(type);
      assert.equal(this.invulnerable(player), true, type);
      assert.equal(this.hit(f.far, player, { ar: 1000, poise: 100, kind: 'light', bleed: 0, unparryable: true }), false, type);
    }
    return original.call(this, type, ...args);
  };
  f.finishRound();
  for (const type of ['comboEnd','death','comboStreak','comboStart']) assert.ok(checked.includes(type));
  assert.equal(f.patch.session.sequence.length, 4);
  for (let i=0;i<120;i++) {
    assert.equal(f.world.invulnerable(player), true);
    assert.equal(f.world.hit(f.far, player, { ar: 1000, poise: 100, kind: 'light', bleed: 0 }), false);
    f.step();
  }
  assert.equal(player.hp, hp);
  f.world.emit = original;
  f.world.reset({ encounter: 'soldier' });
  assert.equal(f.world.invulnerable(f.world.player), false);
});

test('active combo protection survives target removal until interruption is processed and then ends', () => {
  const f = setup();
  const player=f.world.player;
  f.world.enemies=f.world.enemies.filter(enemy=>enemy!==f.target);
  assert.equal(f.world.invulnerable(player),true);
  assert.equal(f.world.hit(f.near,player,{ar:1000,poise:100,kind:'light',bleed:0}),false);
  f.step();
  assert.equal(f.patch.session,null);
  assert.equal(f.world.invulnerable(player),false);
});

test('the gauge rebuilds four and five coloured segments and retains button colours during input', () => {
  const f = setup();
  for (const count of [3,4,5]) {
    const current = f.patch.session;
    current.sequence = Array.from({ length: count }, (_, i) => i % 2 ? 'heavy' : 'light');
    f.patch.presentation.update(current, f.patch.config, true);
    const svg = f.patch.presentation.gauge.children[0];
    assert.equal(svg.children.filter(node => node.attributes.class?.startsWith('patch6-segment ')).length, count * 32);
    assert.equal(svg.children.filter(node => node.attributes.class?.startsWith('patch6-button ')).length, count);
    assert.ok(svg.children.some(node => node.attributes.class?.includes('patch6-segment r1')));
    assert.ok(svg.children.some(node => node.attributes.class?.includes('patch6-segment r2')));
    f.until(1.6);
    f.patch.presentation.update(current, f.patch.config, true);
    assert.ok(svg.children.some(node => node.attributes.class?.includes('r1 active')));
    assert.ok(svg.children.some(node => node.attributes.class === 'patch6-button r2' && node.textContent.includes('K')));
    f.finishRound();
  }
  assert.match(f.patch.presentation.styles.textContent, /r1\{stroke:#4cbaff/);
  assert.match(f.patch.presentation.styles.textContent, /r2\{stroke:#ff6375/);
});

test('reset and uninstall during a continuation cannot schedule another round', () => {
  const f = setup();
  f.finishRound();
  f.world.reset({ encounter: 'soldier' });
  assert.equal(f.patch.session, null);
  f.step();
  assert.equal(f.patch.session, null);
  const g = setup();
  g.finishRound();
  g.patch.uninstall();
  assert.equal(g.context.patch6, undefined);
  assert.equal(g.doc.getElementById('patch6-combo-gauge'), undefined);
});


test('keyboard labels and explicit critical prompt switch to R1/R2 only while a gamepad is connected', () => {
  const f = setup();
  f.patch.uninstall();
  f.context.input = { pad: null };
  const patch = installPatch6(f.context, { random: () => 0.2 });
  f.world.setState(f.target, 'parried', 2.6, { parriedBy: f.world.player.id });
  const session = patch.session;
  session.sequence = ['light','heavy','light'];
  patch.presentation.update(session, patch.config, true);
  assert.ok(patch.presentation.gauge.textContent.includes('1 J'));
  assert.ok(patch.presentation.gauge.textContent.includes('2 K'));
  assert.ok(!patch.presentation.gauge.textContent.includes('R1'));
  assert.ok(!patch.presentation.gauge.textContent.includes('R2'));
  const key = f.doc.getElementById('patch6-finisher-key');
  assert.equal(key.hidden, true);
  session.phase = 'finisher';session.index = 3;session.elapsed = 3.2;
  patch.presentation.update(session, patch.config, true);
  assert.equal(key.hidden, false);
  assert.equal(key.textContent, 'J');
  assert.ok(patch.presentation.gauge.textContent.includes('を押して致命の一撃'));
  f.context.input.pad = { connected: true };
  patch.presentation.update(session, patch.config, true);
  assert.equal(key.textContent, 'R1');
  assert.ok(patch.presentation.gauge.textContent.includes('2 R2'));
  f.context.input.pad.connected = false;
  patch.presentation.update(session, patch.config, true);
  assert.equal(key.textContent, 'J');
  session.phase = 'executing';session.hits = 4;
  patch.presentation.update(session, patch.config, true);
  assert.equal(key.hidden, true);
});


test('compact success and continuation labels follow the round state without a separate banner', () => {
  const f = setup();
  for (const count of [3,4,5]) {
    const completed = f.finishRound();
    f.patch.presentation.update(completed, f.patch.config, true);
    const status = f.doc.getElementById('patch6-combo-status');
    assert.equal(status.hidden, false);
    assert.ok(status.textContent.includes('コンボ成功'));
    if (f.patch.session) {
      f.patch.presentation.update(f.patch.session, f.patch.config, true);
      assert.equal(status.textContent, 'コンボ成功\n連続コンボ発動');
    }
    assert.equal(f.doc.getElementById('patch6-streak-notice'),undefined);
  }
  assert.deepEqual(f.world.events.filter(e => ['comboSuccess','comboStreak'].includes(e.type)).map(e => e.type),
    ['comboSuccess','comboStreak','comboSuccess','comboStreak','comboSuccess']);
});

test('a failed continuation and missing final input cannot trigger another streak', () => {
  const f = setup();
  f.finishRound();
  f.finishRound([2]);
  assert.equal(f.patch.session, null);
  assert.equal(f.world.events.filter(e => e.type === 'comboStreak').length, 1);
  const g = setup();
  for (let i=0;i<3;i++) { g.until(1.53+i*.5);g.step({light:true}); }
  for (let i=0;g.patch.session;i++) { assert.ok(i<1500);g.step(); }
  assert.equal(g.world.events.filter(e => e.type === 'comboSuccess' || e.type === 'comboStreak').length, 0);
});

test('compact labels hide with the gauge and clean up on uninstall', () => {
  const f = setup();
  f.finishRound();
  f.patch.presentation.update(f.patch.session,f.patch.config,true);
  const status=f.doc.getElementById('patch6-combo-status');
  assert.equal(status.hidden,false);
  f.patch.presentation.update(f.patch.session,f.patch.config,false);
  assert.equal(f.patch.presentation.gauge.hidden,true);
  f.patch.presentation.update(f.patch.session,f.patch.config,true);
  assert.equal(f.patch.presentation.gauge.hidden,false);
  f.patch.uninstall();
  assert.equal(f.doc.getElementById('patch6-combo-status'),undefined);
  assert.equal(f.doc.getElementById('patch6-streak-notice'),undefined);
  assert.equal(f.doc.getElementById('patch6-streak-style'),undefined);
});
