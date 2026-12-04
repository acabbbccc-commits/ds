import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ParryGauge } from '../src/ui/parry-gauge.js';
import { Rig } from '../src/render/rig.js';
import { WEAPONS } from '../src/data/weapons.js';
import { CombatWorld } from '../src/combat/world.js';
import { Sound } from '../src/audio/sound.js';
import { CombatCamera } from '../src/render/camera.js';
import { createComboGauge } from '../src/ui/combo-gauge.js';
import { PerspectiveCamera } from 'three';
import { createCombatFixture } from './helpers/combat.js';
import { FixedStepSimulation } from '../src/core/simulation.js';

const DT = 1 / 120;
const empty = { move: { x: 0, y: 0 }, pressed: {}, held: {}, released: {} };
const hit = { ar: 10, poise: 0, bleed: 0, kind: 'light' };

function fixture(options = {}, sceneFactory = null) {
  const values = [0.1, 0.9, 0.1];
  let index = 0;
  const world = new CombatWorld({
    encounter: 'group', weapon: 'sword',
    combo: { continuousCombos: false, random: () => values[index++ % values.length], ...options }
  });
  const combo = world.comboState;
  const scene = sceneFactory?.(world);
  const player = world.player;
  const [target, near, far] = world.enemies;
  world.aiFrozen = true;
  Object.assign(player, { x: 0, y: 0, z: 0, angle: 0 });
  Object.assign(target, { x: 0, y: 0, z: 2, angle: Math.PI, hp: 10000, maxHp: 10000 });
  Object.assign(near, { x: 2, y: 0, z: 1, hp: 10000, maxHp: 10000, defense: 9999 });
  Object.assign(far, { x: 10, y: 0, z: 10, hp: 10000, maxHp: 10000 });
  world.setState(player, 'parry', 0.8);
  player.time = 0.1;
  assert.equal(world.hit(target, player, hit), true);
  world.hitstop = 0;
  world.setState(player, 'idle');
  const advance = seconds => {
    for (let i = 0; i < Math.ceil(seconds / DT); i++) world.step(DT, empty, 0);
  };
  const until = time => {
    for (let i = 0; combo.session?.phase !== 'executing' && combo.session?.elapsed + DT / 2 < time; i++) {
      assert.ok(i < 1000);
      world.step(DT, empty, 0);
    }
  };
  const press = (...actions) => world.step(DT, { ...empty, pressed: Object.fromEntries(actions.map(action => [action, true])) }, 0);
  const select = (results = [true, true, true], finisher = true) => {
    for (let i = 0; i < 3; i++) {
      until(combo.config.previewSeconds + i * combo.config.segmentSeconds + 0.04);
      if (results[i] !== null) press(results[i] ? combo.session.sequence[i] : combo.session.sequence[i] === 'light' ? 'heavy' : 'light');
    }
    until(combo.config.previewSeconds + 3 * combo.config.segmentSeconds + 0.04);
    if (finisher) press('light');
    else advance(combo.config.finisherSeconds + 0.05);
  };
  const finish = () => {
    for (let i = 0; combo.session; i++) {
      assert.ok(i < 2000, 'combo must finish');
      world.step(DT, empty, 0);
    }
  };
  return { world, scene, combo, player, target, near, far, advance, until, press, select, finish };
}

test('parry opens a random three-sector combo, extends riposte time, allows movement and ignores early attacks', () => {
  const f = fixture();
  assert.deepEqual(f.combo.session.sequence, ['light', 'heavy', 'light']);
  assert.ok(f.target.duration >= 4);
  f.world.drainEvents();
  for (let i = 0; i < 100; i++) f.world.step(DT, { ...empty, move: { x: 1, y: 0 }, pressed: { light: true } }, 0);
  assert.ok(Math.abs(f.player.x) > 1);
  assert.equal(f.player.state, 'idle');
  assert.equal(f.target.hp, 10000);
  assert.ok(f.combo.session.results.every(value => value === null));
  assert.ok(!f.world.drainEvents().some(event => ['attackStart', 'criticalStart'].includes(event.type)));
  assert.equal(f.world.startAttack(f.player, 'heavy'), false);
  assert.equal(f.world.startCritical(f.player, f.target, 'riposte'), false);
});

test('four successful inputs defer damage and motion, then deliver four critical hits and identical area damage', () => {
  const f = fixture();
  f.world.drainEvents();
  f.select();
  assert.equal(f.combo.session.phase, 'executing');
  assert.equal(f.player.state, 'attack');
  assert.equal(f.target.hp, 10000);
  assert.equal(f.near.hp, 10000);
  f.finish();
  const events = f.world.drainEvents();
  const targetHits = events.filter(event => event.type === 'hit' && event.id === f.target.id);
  const areaHits = events.filter(event => event.type === 'hit' && event.id === f.near.id);
  assert.equal(events.filter(event => event.type === 'attackStart' && event.combo).length, 3);
  assert.equal(events.filter(event => event.type === 'criticalStart').length, 1);
  assert.equal(targetHits.length, 4);
  assert.deepEqual(areaHits.map(event => event.damage), targetHits.map(event => event.damage));
  assert.ok(targetHits.every(event => event.critical && event.combo));
  assert.equal(f.far.hp, 10000);
  const total = targetHits.reduce((sum, event) => sum + event.damage, 0);
  assert.equal(f.target.hp, 10000 - total);
  assert.equal(events.find(event => event.type === 'comboTotal' && event.id === f.target.id).damage, total);
  assert.equal(f.near.hp, f.target.hp);
});

test('wrong buttons, timeouts and simultaneous buttons fail only their own sector', () => {
  const f = fixture();
  f.select([true, false, null]);
  assert.deepEqual(f.combo.session.results, [true, false, false, true]);
  f.finish();
  assert.equal(f.world.drainEvents().filter(event => event.type === 'attackStart' && event.combo).length, 2);
  const g = fixture();
  g.until(1.54);
  g.press('light', 'heavy');
  g.press('light');
  assert.equal(g.combo.session.results[0], false);
  g.advance(4);
  assert.equal(g.combo.session, null);
  assert.equal(g.target.hp, 10000);
});

test('stun during combo input does not cancel confirmed strikes or the final critical', () => {
  const f = fixture();
  for (const [i, action] of f.combo.session.sequence.entries()) {
    f.until(1.54 + i * 0.5);
    f.press(action);
  }
  f.until(3.04);
  f.player.stamina = 0;
  f.world.staminaState.observe();
  assert.equal(f.world.staminaState.isStunned(), true);
  f.world.drainEvents();
  f.press('light');
  while (f.combo.session && !f.combo.session.finalCritical) {
    assert.equal(f.player.state, 'attack');
    assert.ok(Number.isFinite(f.player.time));
    f.world.step(DT, empty, 0);
  }
  assert.equal(f.player.state, 'critical');
  assert.ok(f.player.stunRemaining > 0);
  f.finish();
  const events = f.world.drainEvents();
  assert.equal(events.filter(e => e.type === 'hit' && e.id === f.target.id).length, 4);
  assert.equal(events.filter(e => e.type === 'stunEnded').length, 1);
});

test('player status advances exactly once per frame during combo strikes', () => {
  const f = fixture();
  f.select();
  Object.assign(f.player, { poison: 5, buff: 'fire', buffTimer: 0.05, regenDelay: 0.2, poise: 0, poiseTimer: 0.05 });
  const hp = f.player.hp;
  f.advance(12 * DT);
  assert.equal(f.player.state, 'attack');
  assert.ok(Math.abs(f.player.poison - 4.9) < 1e-8);
  assert.ok(Math.abs(f.player.regenDelay - 0.1) < 1e-8);
  assert.equal(f.player.buff, 'none');
  assert.equal(f.player.poise, f.player.maxPoise);
  assert.ok(f.player.hp < hp);
  assert.equal(f.target.hp, 10000);
  f.finish();
  assert.equal(f.world.drainEvents().filter(e => e.type === 'hit' && e.id === f.target.id).length, 4);
});

test('player DoT death interrupts a strike before contact', () => {
  const f = fixture();
  f.select();
  Object.assign(f.player, { hp: 0.00001, toxic: 1 });
  f.world.step(DT, empty, 0);
  assert.equal(f.player.state, 'dead');
  assert.equal(f.combo.session, null);
  assert.equal(f.target.hp, 10000);
});

test('missing the final R1 executes only successful inner inputs; ignoring the gauge causes no attacks', () => {
  const f = fixture();
  f.select([true, null, true], false);
  assert.equal(f.combo.session.hits, 2);
  f.finish();
  assert.equal(f.world.drainEvents().filter(event => event.type === 'attackStart' && event.combo).length, 2);
  const g = fixture();
  g.advance(5);
  assert.equal(g.combo.session, null);
  assert.equal(g.target.hp, 10000);
  assert.equal(g.target.state, 'idle');
  assert.equal(g.world.drainEvents().filter(event => event.type === 'attackStart' && event.combo).length, 0);
  assert.equal(g.world.invulnerable(g.player), false);
});

test('the player is invulnerable during selection, travel, all strikes and recovery', () => {
  const f = fixture();
  const hp = f.player.hp;
  assert.equal(f.world.hit(f.near, f.player, hit), false);
  f.select();
  for (let i = 0; f.combo.session; i++) {
    assert.ok(i < 2000);
    assert.equal(f.world.hit(f.near, f.player, hit), false);
    f.world.step(DT, empty, 0);
  }
  assert.equal(f.player.hp, hp);
  assert.equal(f.world.invulnerable(f.player), true);
  f.advance(1.4);
  assert.equal(f.world.hit(f.near, f.player, hit), false);
  f.advance(0.11);
  assert.equal(f.world.invulnerable(f.player), false);
  assert.equal(f.world.hit(f.near, f.player, hit), true);
});

test('lethal early strikes still animate and count four hits, then award deaths and victory once', () => {
  const f = fixture();
  f.target.hp = 1;
  f.near.hp = 1;
  f.far.hp = 0;
  f.world.setState(f.far, 'dead');
  f.select();
  f.finish();
  const events = f.world.drainEvents();
  assert.equal(events.filter(event => event.type === 'hit' && event.id === f.target.id).length, 4);
  assert.equal(events.filter(event => event.type === 'hit' && event.id === f.near.id).length, 4);
  assert.equal(events.filter(event => event.type === 'death').length, 2);
  assert.equal(events.filter(event => event.type === 'victory').length, 1);
  assert.equal(f.world.kills, 2);
  assert.equal(f.target.hp, 0);
  assert.equal(f.near.hp, 0);
});

test('area scaling is configurable and evaluated from the player on each strike', () => {
  const f = fixture({ splashDamageRatio: 0.5, splashRadius: 3 });
  f.select();
  f.finish();
  const events = f.world.drainEvents();
  const primary = events.filter(event => event.type === 'hit' && event.id === f.target.id);
  const splash = events.filter(event => event.type === 'hit' && event.id === f.near.id);
  assert.deepEqual(splash.map(event => event.damage), primary.map(event => Math.round(event.damage / 2)));
  assert.equal(f.far.hp, 10000);
});

test('native critical multipliers are retained and popup totals add no extra damage', () => {
  const f = fixture();
  f.select();
  f.finish();
  const hits = f.world.drainEvents().filter(event => event.type === 'hit' && event.id === f.target.id);
  assert.deepEqual(hits.map(event => event.damage), [25, 25, 25, 25]);
  assert.equal(f.target.hp, 9900);
  assert.equal(f.near.hp, 9900);
});

test('reset discards an executing combo and its deferred deaths', () => {
  const f = fixture();
  f.select();
  f.target.hp = 1;
  f.advance(0.3);
  assert.ok(f.combo.session.totals.get(f.target)?.lethal);
  f.world.reset({ encounter: 'soldier' });
  assert.equal(f.combo.session, null);
  assert.equal(f.world.invulnerable(f.world.player), false);
  f.advance(0.5);
  assert.ok(f.world.enemies.every(enemy => enemy.hp === enemy.maxHp));
  assert.equal(f.world.drainEvents().some(event => event.type === 'death'), false);
});

test('a missed final input and held buttons never leak into a normal attack after selection', () => {
  const f = fixture();
  const simulation = new FixedStepSimulation();
  for (let i = 0; i < 330; i++) simulation.advance(1 / 60, { ...empty, held: { light: true } }, 1, (dt, frame) => f.world.step(dt, frame));
  assert.equal(f.combo.session, null);
  assert.equal(f.target.hp, 10000);
  assert.equal(f.world.drainEvents().filter(event => ['criticalStart', 'attackStart'].includes(event.type)).length, 0);
});

test('ranged parries keep their stamina bonus and open a combo against the source enemy', () => {
  const f = fixture();
  f.world.reset({ encounter: 'group' });
  const p = f.world.player, source = f.world.enemies[0];
  const stamina = p.maxStamina;
  f.world.setState(p, 'parry', 0.8);
  p.time = 0.1;
  assert.equal(f.world.hit(source, p, { ...hit, projectile: true }), true);
  assert.ok(p.maxStamina > stamina);
  assert.equal(f.combo.session.target, source);
  assert.equal(source.state, 'parried');
  assert.ok(source.duration >= 4);
});

test('the gauge shows both rings and three labelled sectors, then hides on pause', () => {
  const { doc } = createCombatFixture();
  const { combo } = fixture({ random: () => 0.9 });
  const presentation = createComboGauge(doc);
  presentation.update(combo.session, combo.config, true);
  const gauge = presentation.gauge;
  assert.equal(gauge.hidden, false);
  assert.equal(gauge.children[0].children.filter(child => child.attributes.class === 'combo-outer').length, 96);
  assert.ok(gauge.textContent.includes('1 K'));
  assert.ok(gauge.textContent.includes('2 K'));
  assert.ok(gauge.textContent.includes('3 K'));
  presentation.update(combo.session, combo.config, false);
  assert.equal(gauge.hidden, true);
});

test('R1/R2 order is preserved and the fourth full-success attack uses the complete critical motion', () => {
  const f = fixture();
  f.world.drainEvents();
  f.select();
  const start = f.world.clock;
  f.advance(1.4);
  assert.equal(f.target.state, 'stagger');
  assert.notEqual(f.near.state, 'victim');
  f.advance(0.12);
  assert.equal(f.player.state, 'critical');
  assert.equal(f.combo.session.finalCritical, true);
  assert.equal(f.player.data.target, f.target);
  assert.equal(f.player.duration, 2.25);
  f.finish();
  assert.ok(Math.abs(f.world.clock - start - 3.75) < 0.1);
  const events = f.world.drainEvents();
  assert.deepEqual(events.filter(e => e.type === 'attackStart' && e.combo).map(e => e.kind), ['light', 'heavy', 'light']);
  assert.equal(events.filter(e => e.type === 'criticalStart').length, 1);
  assert.equal(events.filter(e => e.type === 'hit' && e.id === f.target.id).length, 4);
});

test('combo audio replaces the previous source and splash hits do not create overlapping sounds', () => {
  const sources = [];
  const sound = new Sound();
  sound.samples.set('critical', {});
  sound.ctx = { currentTime: 10, createBufferSource() {
    const source = { stops: [], connect() {}, disconnect() {}, start(...args) { this.started = args; }, stop(...args) { this.stops.push(args); } };
    sources.push(source);
    return source;
  } };
  sound.play({ type: 'hit', combo: true });
  sound.play({ type: 'hit', combo: true, comboSplash: true });
  sound.play({ type: 'hit', combo: true });
  assert.equal(sources.length, 2);
  assert.equal(sources[0].stops.length, 2);
  assert.deepEqual(sources[1].started, [10, 0.18]);
  sound.play({ type: 'comboEnd' });
  assert.equal(sources[1].stops.length, 2);
});

test('combo camera holds one shot and zooms only on a final critical hit', () => {
  const f = fixture();
  const camera = new PerspectiveCamera();
  const cameraRig = new CombatCamera(camera);
  f.select();
  f.world.drainEvents();
  const action = f.combo.session.cameraAction;
  let normalHits = 0;
  let finalHits = 0;
  for (let i = 0; f.combo.session; i++) {
    assert.ok(i < 1000);
    const events = f.world.drainEvents().filter(event => event.type === 'hit' && event.combo && !event.comboSplash);
    for (const event of events) cameraRig.event(event, f.world);
    cameraRig.update(DT, f.world.clock, f.world, {}, false, 0);
    assert.equal(cameraRig.criticalShot.action, action);
    assert.equal(cameraRig.criticalShot.exitSeconds, 0);
    if (events.some(event => !event.comboFinisher)) {
      normalHits++;
      assert.equal(cameraRig.impactAction, null);
      assert.ok(camera.fov >= 48);
    }
    if (events.some(event => event.comboFinisher)) {
      finalHits++;
      assert.equal(cameraRig.impactAction, action);
      assert.ok(camera.fov < 48);
    }
    f.world.step(DT, empty, 0);
  }
  assert.equal(normalHits, 3);
  assert.equal(finalHits, 1);
  cameraRig.update(DT, f.world.clock, f.world, {});
  assert.ok(cameraRig.criticalShot.exitSeconds > 0);
});

test('every partial result skips failed slots for every weapon and hand mode, and preserve every step of successful multi-hit motions', () => {
  for (const weapon of Object.keys(WEAPONS)) for (const twoHand of [false, true]) for (let mask = 1; mask < 15; mask++) {
    const f = fixture();
    f.player.weapon = weapon;
    f.player.twoHand = twoHand;
    const inner = [0,1,2].map(i => !!(mask & (1 << i)));
    const finisher = !!(mask & 8);
    const expected = ['light','heavy','light','light'].filter((_, i) => mask & (1 << i));
    f.world.drainEvents();
    f.select(inner, finisher);
    const started = f.combo.session.executionStarted;
    const duration = f.combo.session.normalDuration;
    const contactCount = f.combo.session.plans.reduce((sum, plan) => sum + (plan.data.windows?.length || 1), 0);
    for (let i = 0; f.combo.session; i++) {
      assert.ok(i < 500);
      const data = f.player.data;
      if (!data.windows) assert.equal(data.duration, data.windup + data.active + data.recovery);
      assert.ok(Number.isFinite(f.player.time));
      assert.ok(f.player.time <= data.duration + 1e-8);
      f.world.step(DT, empty, 0);
    }
    assert.ok(Math.abs(f.world.clock - started - duration) <= DT * (expected.length + 1), `${weapon}: ${mask}`);
    const events = f.world.drainEvents();
    assert.deepEqual(events.filter(e => e.type === 'attackStart' && e.combo).map(e => e.kind), expected);
    assert.equal(events.filter(e => e.type === 'hit' && e.id === f.target.id).length, contactCount);
    assert.equal(events.filter(e => e.type === 'criticalStart').length, 0);
  }
});

test('partial combo poses blend into the next attack and idle without a reserved failed slot', () => {
  const f = fixture({}, world => {
    const rig = new Rig(world.player);
    return { rigs: [rig], update(dt) { rig.update(dt, world.clock); }, bind() {} };
  });
  const scene = f.scene, rig = scene.rigs[0];
  f.select([true,false,true]);
  scene.update(1/120);
  while (f.combo.session.strike === 1) {
    f.world.step(DT, empty, 0);
    scene.update(DT);
  }
  const before = rig.rArm.quaternion.clone();
  f.world.step(DT, empty, 0);
  scene.update(DT);
  assert.ok(before.angleTo(rig.rArm.quaternion) < 0.2);
  while (f.combo.session) { f.world.step(DT, empty, 0); scene.update(DT); }
  const end = rig.rArm.quaternion.clone();
  scene.update(DT);
  assert.ok(end.angleTo(rig.rArm.quaternion) < 0.2);
  for (let i=0;i<12;i++) scene.update(DT);
  for (const joint of [rig.body,rig.rArm,rig.lArm,rig.weapon]) {
    assert.ok(joint.quaternion.toArray().every(Number.isFinite));
  }
  rig.dispose();
});


test('full success preserves all black knight R1 stages before the final critical attack', () => {
  const f = fixture();
  f.player.weapon = 'blackKnightSword';
  f.world.drainEvents();
  f.select();
  const normal = f.combo.session.normalDuration;
  assert.ok(normal > 1.5);
  const started = f.combo.session.executionStarted;
  f.finish();
  const events = f.world.drainEvents();
  assert.equal(events.filter(e => e.type === 'hit' && e.id === f.target.id).length, 10);
  assert.equal(events.filter(e => e.type === 'criticalStart').length, 1);
  assert.ok(f.world.clock - started >= normal + 2.25 - DT);
});


test('partial combos receive exactly 1.5 seconds of post-motion protection and reset clears it', () => {
  const f=fixture();
  f.select([true,false,false]);
  f.finish();
  assert.equal(f.world.invulnerable(f.player),true);
  const ended=f.world.clock;
  f.world.clock=ended+1.5-1e-6;
  assert.equal(f.world.invulnerable(f.player),true);
  f.world.clock=ended+1.5;
  assert.equal(f.world.invulnerable(f.player),false);
  const g=fixture();g.select();g.finish();
  assert.equal(g.world.invulnerable(g.player),true);
  g.world.reset({encounter:'soldier'});
  assert.equal(g.world.invulnerable(g.world.player),false);
});


test('target DoT death during preparation, normal strikes or the critical motion grants 1.5 seconds of protection', () => {
  for (const phase of ['preview','attack','critical']) for (const status of ['poison','toxic']) {
    const f=fixture();
    if(phase!=='preview')f.select();
    if(phase==='critical')f.advance(1.55);
    assert.equal(phase==='preview'?f.combo.session.phase:f.player.state,phase);
    f.world.drainEvents();
    f.target.hp=.00001;
    f.target[status]=1;
    f.world.step(DT,empty,0);
    const died=f.world.clock;
    assert.equal(f.target.hp,0);
    assert.equal(f.target.state,'dead');
    assert.equal(f.combo.session,null);
    assert.equal(f.player.state,'idle');
    assert.equal(f.world.invulnerable(f.player),true);
    assert.equal(f.world.hit(f.near,f.player,hit),false);
    const events=f.world.drainEvents();
    assert.equal(events.filter(e=>e.type==='death'&&e.id===f.target.id).length,1);
    assert.equal(events.filter(e=>e.type==='comboEnd'&&e.reason==='targetDied').length,1);
    f.world.clock=died+1.5-1e-6;
    assert.equal(f.world.invulnerable(f.player),true);
    f.world.clock=died+1.5;
    assert.equal(f.world.invulnerable(f.player),false);
    assert.equal(f.world.hit(f.near,f.player,hit),true);
  }
});

test('lethal DoT starts a new round only after full input success and with an eligible target nearby', () => {
  for (const scenario of ['attack', 'critical', 'preview', 'partial', 'out of range']) {
    const f = fixture({ continuousCombos: true });
    if (scenario !== 'preview') f.select(scenario === 'partial' ? [true, false, true] : undefined);
    if (scenario === 'critical') f.advance(1.55);
    if (scenario === 'out of range') f.near.x = 10;
    const continues = scenario === 'attack' || scenario === 'critical';
    f.world.drainEvents();
    f.target.hp = 0.00001;
    f.target.poison = 1;
    f.world.step(DT, empty, 0);

    assert.equal(f.target.state, 'dead', scenario);
    assert.equal(f.player.state, 'idle', scenario);
    assert.equal(f.combo.session?.target.id, continues ? f.near.id : undefined, scenario);
    const events = f.world.drainEvents();
    assert.equal(events.filter(event => event.type === 'comboStreak').length, continues ? 1 : 0, scenario);
    if (continues) assert.equal(f.combo.session.sequence.length, 4, scenario);
  }
});


test('parry gauge forecasts the next attack during post-combo invulnerability without removing protection', () => {
  const f=fixture();
  const gauge={el:{hidden:true,dataset:{},classList:{toggle(){}}},options:{parryGauge:true},
    label:{},hint:{},pointer:{setAttribute(){}},segments:Array.from({length:96},()=>({setAttribute(){}})),
    hide:ParryGauge.prototype.hide,update:ParryGauge.prototype.update};
  f.select();
  f.finish();
  Object.assign(f.near,{x:f.player.x,z:f.player.z+1.5,y:0,angle:Math.PI,weapon:'sword'});
  f.world.setState(f.near,'idle');
  assert.equal(f.world.startAttack(f.near,'light'),true);
  assert.equal(f.world.invulnerable(f.player),true);
  gauge.update(f.world,true);
  assert.equal(gauge.el.hidden,false);
  const hp=f.player.hp;
  assert.equal(f.world.hit(f.near,f.player,hit),false);
  assert.equal(f.player.hp,hp);
  assert.equal(f.world.invulnerable(f.player),true);
  gauge.options.parryGauge=false;gauge.update(f.world,true);
  assert.equal(gauge.el.hidden,true);
  gauge.options.parryGauge=true;gauge.update(f.world,false);
  assert.equal(gauge.el.hidden,true);
  f.world.setState(f.player,'roll',.6,{invincible:.3});
  gauge.update(f.world,true);
  assert.equal(gauge.el.hidden,true);
  f.world.setState(f.player, 'idle');
  assert.equal(f.world.startParry(f.player), true);
  f.player.time = 0.1;
  assert.equal(f.world.hit(f.near, f.player, { ...hit, unparryable: true }), false);
  assert.equal(f.world.hit(f.near, f.player, hit, true), false);
  assert.equal(f.world.hit(f.near, f.player, hit), true);
  assert.equal(f.player.hp, hp);
  assert.equal(f.near.state, 'parried');
  assert.equal(f.combo.session?.target, f.near);
});
