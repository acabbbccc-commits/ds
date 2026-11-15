import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ParryGauge } from '../src/ui/parry-gauge.js';
import { Rig } from '../src/render/rig.js';
import { WEAPONS } from '../src/data/weapons.js';
import { CombatWorld } from '../src/combat/world.js';
import { installPatch6, PATCH6_COMBO } from '../patch6.js';
import { createCombatFixture } from './helpers/combat.js';
import { FixedStepSimulation } from '../src/core/simulation.js';

const DT = 1 / 120;
const empty = { move: { x: 0, y: 0 }, pressed: {}, held: {}, released: {} };
const hit = { ar: 10, poise: 0, bleed: 0, kind: 'light' };

function fixture(options = {}, sceneFactory = null) {
  const world = new CombatWorld({ encounter: 'group', weapon: 'sword' });
  const context = { world };
  if (sceneFactory) context.scene = sceneFactory(world);
  const values = [0.1, 0.9, 0.1];
  let index = 0;
  const patch = installPatch6(context, { continuousCombos: false, random: () => values[index++ % values.length], ...options });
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
    for (let i = 0; patch.session?.phase !== 'executing' && patch.session?.elapsed + DT / 2 < time; i++) {
      assert.ok(i < 1000);
      world.step(DT, empty, 0);
    }
  };
  const press = (...actions) => world.step(DT, { ...empty, pressed: Object.fromEntries(actions.map(action => [action, true])) }, 0);
  const select = (results = [true, true, true], finisher = true) => {
    for (let i = 0; i < 3; i++) {
      until(patch.config.previewSeconds + i * patch.config.segmentSeconds + 0.04);
      if (results[i] !== null) press(results[i] ? patch.session.sequence[i] : patch.session.sequence[i] === 'light' ? 'heavy' : 'light');
    }
    until(patch.config.previewSeconds + 3 * patch.config.segmentSeconds + 0.04);
    if (finisher) press('light');
    else advance(patch.config.finisherSeconds + 0.05);
  };
  const finish = () => {
    for (let i = 0; patch.session; i++) {
      assert.ok(i < 2000, 'combo must finish');
      world.step(DT, empty, 0);
    }
  };
  return { world, context, patch, player, target, near, far, advance, until, press, select, finish };
}

test('parry opens a random three-sector combo, extends riposte time, allows movement and ignores early attacks', () => {
  const f = fixture();
  assert.deepEqual(f.patch.session.sequence, ['light', 'heavy', 'light']);
  assert.ok(f.target.duration >= 4);
  f.world.drainEvents();
  for (let i = 0; i < 100; i++) f.world.step(DT, { ...empty, move: { x: 1, y: 0 }, pressed: { light: true } }, 0);
  assert.ok(Math.abs(f.player.x) > 1);
  assert.equal(f.player.state, 'idle');
  assert.equal(f.target.hp, 10000);
  assert.ok(f.patch.session.results.every(value => value === null));
  assert.ok(!f.world.drainEvents().some(event => ['attackStart', 'criticalStart'].includes(event.type)));
  assert.equal(f.world.startAttack(f.player, 'heavy'), false);
  assert.equal(f.world.startCritical(f.player, f.target, 'riposte'), false);
});

test('four successful inputs defer damage and motion, then deliver four critical hits and identical area damage', () => {
  const f = fixture();
  f.world.drainEvents();
  f.select();
  assert.equal(f.patch.session.phase, 'executing');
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
  assert.deepEqual(f.patch.session.results, [true, false, false, true]);
  f.finish();
  assert.equal(f.world.drainEvents().filter(event => event.type === 'attackStart' && event.combo).length, 2);
  const g = fixture();
  g.until(1.54);
  g.press('light', 'heavy');
  g.press('light');
  assert.equal(g.patch.session.results[0], false);
  g.advance(4);
  assert.equal(g.patch.session, null);
  assert.equal(g.target.hp, 10000);
});

test('missing the final R1 executes only successful inner inputs; ignoring the gauge causes no attacks', () => {
  const f = fixture();
  f.select([true, null, true], false);
  assert.equal(f.patch.session.hits, 2);
  f.finish();
  assert.equal(f.world.drainEvents().filter(event => event.type === 'attackStart' && event.combo).length, 2);
  const g = fixture();
  g.advance(5);
  assert.equal(g.patch.session, null);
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
  for (let i = 0; f.patch.session; i++) {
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
  try {
    f.select();
    f.finish();
    const hits = f.world.drainEvents().filter(event => event.type === 'hit' && event.id === f.target.id);
    assert.deepEqual(hits.map(event => event.damage), [25, 25, 25, 25]);
    assert.equal(f.target.hp, 9900);
    assert.equal(f.near.hp, 9900);
  } finally {
    f.patch.uninstall();
  }
});

test('reset and uninstall clear protection, deferred deaths and UI, and reinstall is idempotent', () => {
  const f = fixture();
  assert.equal(installPatch6(f.context), f.patch);
  f.select();
  f.target.hp = 1;
  f.advance(0.3);
  assert.ok(f.patch.session.totals.get(f.target)?.lethal);
  f.patch.uninstall();
  assert.equal(f.target.hp, 0);
  assert.equal(f.target.state, 'dead');
  assert.equal(f.player.state, 'idle');
  assert.equal(f.world.invulnerable(f.player), false);
  f.patch.uninstall();
  const patch = installPatch6(f.context);
  f.world.reset({ encounter: 'soldier' });
  assert.equal(patch.session, null);
  assert.equal(f.world.invulnerable(f.world.player), false);
});

test('a missed final input and held buttons never leak into a normal attack after selection', () => {
  const f = fixture();
  const simulation = new FixedStepSimulation();
  for (let i = 0; i < 330; i++) simulation.advance(1 / 60, { ...empty, held: { light: true } }, 1, (dt, frame) => f.world.step(dt, frame));
  assert.equal(f.patch.session, null);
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
  assert.equal(f.patch.session.target, source);
  assert.equal(source.state, 'parried');
  assert.ok(source.duration >= 4);
});

test('the gauge shows both rings and three labelled sectors, then hides on pause and removes on uninstall', () => {
  const { world, doc } = createCombatFixture();
  const hud = { update() {}, event() {}, reset() {} };
  const context = { world, hud, document: doc, mode: 'play' };
  const patch = installPatch6(context, { random: () => 0.9 });
  const target = world.enemies[0];
  world.setState(target, 'parried', 2.6, { parriedBy: world.player.id });
  hud.update(DT, world, null, true);
  const gauge = doc.getElementById('patch6-combo-gauge');
  assert.equal(gauge.hidden, false);
  assert.equal(gauge.children[0].children.filter(child => child.attributes.class === 'patch6-outer').length, 96);
  assert.ok(gauge.textContent.includes('1 K'));
  assert.ok(gauge.textContent.includes('2 K'));
  assert.ok(gauge.textContent.includes('3 K'));
  hud.update(DT, world, null, false);
  assert.equal(gauge.hidden, true);
  patch.uninstall();
  assert.equal(doc.getElementById('patch6-combo-gauge'), undefined);
  assert.equal(doc.getElementById('patch6-combo-style'), undefined);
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
  assert.equal(f.patch.session.finalCritical, true);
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
  const f = fixture();
  f.patch.uninstall();
  const sources = [];
  const sound = { samples: new Map([['critical', {}]]), master: {}, muted: false,
    ctx: { currentTime: 10, createBufferSource() {
      const source = { stops: [], connect() {}, disconnect() {}, start(...args) { this.started = args; }, stop(...args) { this.stops.push(args); } };
      sources.push(source); return source;
    } }, play() { throw Error('combo must use its dedicated sound channel'); } };
  f.context.sound = sound;
  const patch = installPatch6(f.context);
  sound.play({ type: 'hit', combo: true });
  sound.play({ type: 'hit', combo: true, comboSplash: true });
  sound.play({ type: 'hit', combo: true });
  assert.equal(sources.length, 2);
  assert.equal(sources[0].stops.length, 2);
  assert.deepEqual(sources[1].started, [10, 0.18]);
  patch.uninstall();
});


test('combo camera calls the same critical camera path while preserving the real attack state', () => {
  const f = fixture();
  f.patch.uninstall();
  const views = [], impacts = [];
  const cameraRig = { event(event, world) { this.impactAction = world.player.data; this.impactAge = 0; }, impactAge: 0, update() { throw Error('normal camera must be bypassed'); },
    updateCritical(view) { views.push(view); impacts.push({ critical: view.player.state === 'critical', active: this.impactAction === view.player.data }); } };
  f.context.scene = { cameraRig };
  const patch = installPatch6(f.context, { continuousCombos: false, random: () => 0.9 });
  f.world.setState(f.target, 'parried', 2.6, { parriedBy: f.player.id });
  patch.session.results = [true,true,true,null];
  patch.session.elapsed = 3.05;
  f.press('light');
  cameraRig.update(1/60, f.world.clock, f.world, {}, false, 0);
  assert.equal(views.length, 1);
  assert.equal(views[0].player.data.target, f.target);
  assert.equal(f.player.state, 'attack');
  assert.equal(patch.session.sequence.join(','), 'heavy,heavy,heavy');
  const action = views[0].player.data;
  for (let i = 0; patch.session; i++) {
    assert.ok(i < 1000);
    cameraRig.event({ type: 'hit', combo: true }, f.world);
    cameraRig.update(1/60, f.world.clock, f.world, {}, false, 0);
    f.world.step(DT, empty, 0);
  }
  assert.ok(views.length > 100);
  assert.ok(views.every(view => view.player.data === action));
  assert.ok(views.every(view => view.player.time <= 1.3));
  assert.ok(views.some(view => view.player.state === 'critical'));
  assert.ok(impacts.filter(frame => !frame.critical).every(frame => !frame.active));
  assert.ok(impacts.filter(frame => frame.critical).every(frame => frame.active));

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
    const started = f.patch.session.executionStarted;
    const duration = f.patch.session.normalDuration;
    const contactCount = f.patch.session.plans.reduce((sum, plan) => sum + (plan.data.windows?.length || 1), 0);
    for (let i = 0; f.patch.session; i++) {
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
  const scene = f.context.scene, rig = scene.rigs[0];
  f.select([true,false,true]);
  scene.update(1/120);
  while (f.patch.session.strike === 1) {
    f.world.step(DT, empty, 0);
    scene.update(DT);
  }
  const before = rig.rArm.quaternion.clone();
  f.world.step(DT, empty, 0);
  scene.update(DT);
  assert.ok(before.angleTo(rig.rArm.quaternion) < 0.2);
  while (f.patch.session) { f.world.step(DT, empty, 0); scene.update(DT); }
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
  const normal = f.patch.session.normalDuration;
  assert.ok(normal > 1.5);
  const started = f.patch.session.executionStarted;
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
  const h=fixture();h.select();h.finish();h.patch.uninstall();
  assert.equal(h.world.invulnerable(h.player),false);
});


test('target DoT death during preparation, normal strikes or the critical motion grants 1.5 seconds of protection', () => {
  for (const phase of ['preview','attack','critical']) for (const status of ['poison','toxic']) {
    const f=fixture();
    if(phase!=='preview')f.select();
    if(phase==='critical')f.advance(1.55);
    assert.equal(phase==='preview'?f.patch.session.phase:f.player.state,phase);
    f.world.drainEvents();
    f.target.hp=.00001;
    f.target[status]=1;
    f.world.step(DT,empty,0);
    const died=f.world.clock;
    assert.equal(f.target.hp,0);
    assert.equal(f.target.state,'dead');
    assert.equal(f.patch.session,null);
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


test('parry gauge forecasts the next attack during post-combo invulnerability without removing protection', () => {
  const f=fixture();f.patch.uninstall();
  const gauge={el:{hidden:true,dataset:{},classList:{toggle(){}}},options:{parryGauge:true},
    label:{},hint:{},pointer:{setAttribute(){}},segments:Array.from({length:96},()=>({setAttribute(){}})),
    hide:ParryGauge.prototype.hide,update:ParryGauge.prototype.update};
  const hud={parryGauge:gauge,update(dt,world,scene,active){gauge.update(world,active);}};
  f.context.hud=hud;
  const patch=installPatch6(f.context,{continuousCombos:false});
  f.world.setState(f.target,'parried',2.6,{parriedBy:f.player.id});
  patch.session.results=[true,true,true,true];patch.session.elapsed=3.03;
  f.world.step(DT,{...empty,pressed:{light:true}},0);
  for(let i=0;patch.session;i++){assert.ok(i<1000);f.world.step(DT,empty,0);}
  Object.assign(f.near,{x:f.player.x,z:f.player.z+1.5,y:0,angle:Math.PI,weapon:'sword'});
  f.world.setState(f.near,'idle');
  assert.equal(f.world.startAttack(f.near,'light'),true);
  assert.equal(f.world.invulnerable(f.player),true);
  hud.update(DT,f.world,null,true);
  assert.equal(gauge.el.hidden,false);
  const hp=f.player.hp;
  assert.equal(f.world.hit(f.near,f.player,hit),false);
  assert.equal(f.player.hp,hp);
  assert.equal(f.world.invulnerable(f.player),true);
  gauge.options.parryGauge=false;hud.update(DT,f.world,null,true);
  assert.equal(gauge.el.hidden,true);
  gauge.options.parryGauge=true;hud.update(DT,f.world,null,false);
  assert.equal(gauge.el.hidden,true);
  f.world.setState(f.player,'roll',.6,{invincible:.3});
  hud.update(DT,f.world,null,true);
  assert.equal(gauge.el.hidden,true);
});
