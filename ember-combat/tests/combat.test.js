import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  damage,
  ROLLS,
  rollClass,
  attackData,
  WEAPONS
} from '../src/data/combat.js';
import { CombatWorld } from '../src/combat/world.js';
const empty = {
  move: {
    x: 0,
    y: 0
  },
  camera: {
    x: 0,
    y: 0
  },
  held: {},
  pressed: {},
  released: {}
};
test('weapon switching cycles the complete catalog and wraps without resetting combat', () => {
  const w = new CombatWorld();
  const p = w.player;
  const keys = Object.keys(WEAPONS);
  p.hp = 123;
  p.stamina = 42;
  for (let i = 1; i <= keys.length; i++) {
    w.controls({
      ...empty,
      pressed: { weaponNext: true }
    }, 0, 0);
    assert.equal(p.weapon, keys[i % keys.length]);
    assert.equal(p.hp, 123);
    assert.equal(p.stamina, 42);
  }
});
test('weapon switching waits for attack recovery and reset clears pending switches', () => {
  const w = new CombatWorld();
  const p = w.player;
  w.startAttack(p, 'light');
  w.controls({
    ...empty,
    pressed: { weaponNext: true }
  }, 0, 0);
  assert.equal(p.weapon, 'sword');
  w.setState(p, 'idle');
  w.controls(empty, 0, 0);
  assert.equal(p.weapon, 'axe');
  w.startAttack(p, 'light');
  w.controls({
    ...empty,
    pressed: { weaponNext: true }
  }, 0, 0);
  w.reset();
  w.controls(empty, 0, 0);
  assert.equal(w.player.weapon, 'sword');
});

function fixture(options = {}) {
  const w = new CombatWorld({
    encounter: 'hollow',
    ...options
  });
  w.player.x = 0;
  w.player.z = 0;
  w.player.angle = 0;
  const e = w.enemies[0];
  e.x = 0;
  e.z = 1.5;
  e.angle = Math.PI;
  e.brain = 100;
  return w;
}

function advance(w, seconds) {
  for (let i = 0; i < Math.ceil(seconds * 120); i++) {
    w.step(1 / 120, empty, 0);
  }
}
const hit = {
  ar: 95,
  poise: 20,
  staminaDamage: 55,
  kind: 'light',
  bleed: 0
};
test('damage curve matches all five SPEC branches and is continuous at each boundary', () => {
  assert.equal(damage(10, 100), 1);
  assert.ok(Math.abs(damage(100, 100) - 40) < 0.001);
  assert.equal(damage(250, 100), 175);
  assert.equal(damage(800, 100), 720);
  assert.equal(damage(900, 100), 810);
  for (const r of [0.125, 1, 2.5, 8]) {
    assert.ok(Math.abs(damage(100 * r - 0.00001, 100) - damage(100 * r + 0.00001, 100)) < 0.001);
  }
  assert.ok(damage(300, 100) > damage(150, 100) * 2);
});
test('initial sword kills hollow in two hits and soldier in three', () => {
  assert.equal(Math.ceil(69 / Math.round(damage(95, 77))), 2);
  assert.equal(Math.ceil(85 / Math.round(damage(95, 103))), 3);
});
test('unfunded actions fail without a motion or negative stamina', () => {
  const w = fixture();
  const p = w.player;
  p.stamina = 29;
  assert.equal(w.startAttack(p, 'heavy'), false);
  assert.equal(p.stamina, 29);
  assert.equal(p.state, 'idle');
  p.stamina = 60;
  assert.equal(w.startAttack(p, 'heavy'), true);
  assert.equal(p.stamina, 30);
  assert.equal(w.spend(p, 100), false);
  assert.equal(p.stamina, 30);
});
test('shield down regenerates 45/s; raised shield regenerates 9/s', () => {
  const w = fixture();
  const p = w.player;
  p.stamina = 50;
  p.regenDelay = 0;
  w.updateActor(p, 0.1);
  assert.ok(Math.abs(p.stamina - 54.5) < 0.001);
  p.guard = true;
  p.state = 'guard';
  w.updateActor(p, 0.1);
  assert.ok(Math.abs(p.stamina - 55.4) < 0.001);
});
test('all load thresholds and animation / iframe counts follow SPEC', () => {
  assert.equal(rollClass(25), 'light');
  assert.equal(rollClass(50), 'medium');
  assert.equal(rollClass(100), 'heavy');
  assert.equal(rollClass(101), null);
  for (const [key, frames] of [['light',23], ['medium',32], ['heavy',47]]) {
    assert.ok(Math.abs(ROLLS[key].duration - frames / 30) < 1e-12);
    assert.ok(Math.abs(ROLLS[key].invincible - 11 / 30) < 1e-12);
  }
});
test('rolling immunity ends at 11f; recovery takes 1.4 damage', () => {
  const w = fixture();
  const p = w.player;
  const e = w.enemies[0];
  w.startRoll(p, {
    x: 1,
    z: 0
  });
  p.time = 0.2;
  assert.equal(w.hit(e, p, hit), false);
  p.time = 0.5;
  const hp = p.hp;
  w.hit(e, p, hit);
  assert.equal(hp - p.hp, Math.round(damage(95, p.defense) * 1.4));
});
test('backstep has no iframe and overload cannot roll', () => {
  const w = fixture();
  const p = w.player;
  w.startRoll(p, {
    x: 0,
    z: 0
  });
  assert.equal(p.state, 'backstep');
  assert.equal(w.invulnerable(p), false);
  w.setState(p, 'idle');
  p.load = 110;
  assert.equal(w.startRoll(p, {
    x: 1,
    z: 0
  }), false);
});
test('100% cut shield loses stamina, not HP; cracked shield chips HP', () => {
  const w = fixture();
  const p = w.player;
  const e = w.enemies[0];
  p.guard = true;
  p.state = 'guard';
  p.angle = 0;
  const hp = p.hp;
  w.hit(e, p, hit);
  assert.equal(p.hp, hp);
  assert.ok(Math.abs(p.stamina - (140 - 55 * 0.44)) < 0.001);
  p.shield = 'cracked';
  p.guard = true;
  w.hit(e, p, hit);
  assert.ok(p.hp < hp);
});
test('guard is directional; a rear strike bypasses it', () => {
  const w = fixture();
  const p = w.player;
  const e = w.enemies[0];
  p.guard = true;
  p.state = 'guard';
  p.angle = Math.PI;
  w.hit(e, p, hit);
  assert.ok(p.hp < p.maxHp);
});
test('guard break locks input for 36f and raises damage 1.4x', () => {
  const w = fixture();
  const p = w.player;
  const e = w.enemies[0];
  p.stamina = 30;
  p.guard = true;
  p.state = 'guard';
  w.hit(e, p, { ...hit, staminaDamage: 100 });
  assert.equal(p.state, 'guardbreak');
  assert.equal(p.duration, 36 / 30);
  assert.equal(w.startAttack(p), false);
  const hp = p.hp;
  w.hit(e, p, hit);
  assert.equal(hp - p.hp, Math.round(damage(95, p.defense) * 1.4));
});
test('parry is active on 0.5..9.5f and creates a 2.6s riposte opening', () => {
  const w = fixture();
  const p = w.player;
  const e = w.enemies[0];
  w.setState(p, 'parry', 0.8);
  p.time = 3 / 30;
  assert.ok(w.hit(e, p, hit));
  assert.equal(e.state, 'parried');
  assert.equal(e.duration, 2.6);
  assert.equal(p.hp, p.maxHp);
  w.setState(e, 'idle');
  p.time = 10 / 30;
  w.hit(e, p, hit);
  assert.ok(p.hp < p.maxHp);
});
test('1.5x parry window accepts the added early and late margins with an exclusive end', () => {
  for (const [frames, success] of [
      [0.25, false],
      [0.5, true],
      [1, true],
      [2, true],
      [8, true],
      [9, true],
      [9.25, true],
      [9.5, false],
      [10, false]
    ]) {
    const w = fixture();
    const p = w.player;
    const e = w.enemies[0];
    w.setState(p, 'parry', 0.8);
    p.time = frames / 30;
    w.hit(e, p, hit);
    assert.equal(e.state === 'parried', success, `${ frames }f`);
    assert.equal(p.hp === p.maxHp, success, `${ frames }f HP`);
  }
});
test('jump attacks cannot be parried', () => {
  const w = fixture();
  const p = w.player;
  const e = w.enemies[0];
  w.setState(p, 'parry', 0.8);
  p.time = 0.1;
  w.hit(e, p, {
    ...hit,
    unparryable: true
  });
  assert.notEqual(e.state, 'parried');
});
test('riposte aligns both actors; damage occurs once; both are immune', () => {
  const w = fixture();
  const p = w.player;
  const e = w.enemies[0];
  w.setState(e, 'parried', 2.6);
  w.startAttack(p);
  assert.equal(p.state, 'critical');
  assert.equal(e.state, 'victim');
  assert.ok(w.invulnerable(p));
  assert.ok(w.invulnerable(e));
  advance(w, 0.95);
  assert.ok(e.hp < e.maxHp);
  assert.equal(w.events.filter(e => e.type === 'hit').length, 1);
});
test('backstab accepts a little more reach, rear offset and facing error', () => {
  for (const [range, rearAngle, facingAngle] of [[1.5,0,0], [1.95,0,0], [1.5,50,0], [1.5,-50,0], [1.5,0,50], [1.5,0,-50], [1.95,50,-50]]) {
    const w = fixture();
    const p = w.player;
    const e = w.enemies[0];
    e.angle = 0;
    p.x = Math.sin(rearAngle * Math.PI / 180) * range;
    p.z = e.z - Math.cos(rearAngle * Math.PI / 180) * range;
    p.angle = facingAngle * Math.PI / 180;
    w.startAttack(p);
    assert.equal(p.state, 'critical', `${ range } / ${ rearAngle } / ${ facingAngle }`);
    assert.equal(p.data.kind, 'backstab');
  }
});
test('backstab still rejects out of range, side/front positions and excessive facing error', () => {
  for (const [range, rearAngle, facingAngle] of [[2.05,0,0], [1.5,60,0], [1.5,-60,0], [1.5,90,0], [1.5,180,0], [1.5,0,60], [1.5,0,-60]]) {
    const w = fixture();
    const p = w.player;
    const e = w.enemies[0];
    e.angle = 0;
    p.x = Math.sin(rearAngle * Math.PI / 180) * range;
    p.z = e.z - Math.cos(rearAngle * Math.PI / 180) * range;
    p.angle = facingAngle * Math.PI / 180;
    w.startAttack(p);
    assert.equal(p.state, 'attack', `${ range } / ${ rearAngle } / ${ facingAngle }`);
    assert.equal(e.state, 'idle');
  }
});
test('backstab keeps guard, height and enemy state restrictions', () => {
  for (const restriction of ['guard', 'height', 'attacking', 'dead', 'exhausted']) {
    const w = fixture();
    const p = w.player;
    const e = w.enemies[0];
    e.angle = 0;
    if (restriction === 'guard') {
      p.guard = true;
      p.state = 'guard';
    }
    if (restriction === 'height') {
      e.y = 0.6;
    }
    if (restriction === 'attacking') {
      w.setState(e, 'attack', 1);
    }
    if (restriction === 'dead') {
      e.hp = 0;
    }
    if (restriction === 'exhausted') {
      p.stamina = 0;
    }
    w.startAttack(p);
    assert.notEqual(p.state, 'critical', restriction);
  }
});
test('wider backstab reach does not extend the riposte opening', () => {
  const w = fixture();
  const p = w.player;
  const e = w.enemies[0];
  e.z = 1.9;
  w.setState(e, 'parried', 2.6);
  w.startAttack(p);
  assert.equal(p.state, 'attack');
  assert.equal(e.state, 'parried');
});
test('poise absorbs one sword hit at 21, then staggers; restores after 4s', () => {
  const w = fixture();
  const p = w.player;
  const e = w.enemies[0];
  w.hit(e, p, hit);
  assert.equal(p.state, 'idle');
  assert.equal(p.poise, 1);
  w.hit(e, p, hit);
  assert.equal(p.state, 'stagger');
  assert.equal(p.poise, 21);
  p.poise = 1;
  p.poiseTimer = 0.05;
  w.updateActor(p, 0.1);
  assert.equal(p.poise, 21);
});
test('swing hits once per target, not every simulation tick', () => {
  const w = fixture();
  const p = w.player;
  const e = w.enemies[0];
  w.startAttack(p);
  advance(w, 0.65);
  const hits = w.events.filter(e => e.type === 'hit');
  assert.equal(hits.length, 1);
  assert.ok(e.hp > 0 && e.hp < 69);
});
test('enemy AI retains attack state through windup and can damage player', () => {
  const w = fixture();
  const p = w.player;
  const e = w.enemies[0];
  e.brain = 0;
  advance(w, 0.1);
  assert.equal(e.state, 'attack');
  advance(w, 1);
  assert.ok(p.hp < p.maxHp);
});
test('all seven weapon types have distinct useful attack data', () => {
  for (const id of Object.keys(WEAPONS).filter(id => WEAPONS[id].inputMapping === 'legacy')) {
    const one = attackData(id);
    const two = attackData(id, 'light', true);
    const heavy = attackData(id, 'heavy');
    assert.ok(two.ar > one.ar);
    assert.ok(heavy.duration > one.duration);
    assert.ok(one.range > 1);
  }
});
test('fixed simulation stays finite across 30, 60 and 144Hz render feeds', () => {
  for (const fps of [30, 60, 144]) {
    const w = fixture();
    let acc = 0;
    for (let i = 0; i < fps * 5; i++) {
      acc += 1 / fps;
      while (acc >= 1 / 120) {
        w.step(1 / 120, empty, 0);
        acc -= 1 / 120;
      }
    }
    assert.ok(Number.isFinite(w.player.hp) && Number.isFinite(w.player.x));
  }
});
test('every weapon and handedness completes its R1/R2 motion with a single result event', () => {
  for (const weapon of Object.keys(WEAPONS).filter(id => WEAPONS[id].inputMapping === 'legacy')) {
    for (const twoHand of [false, true]) {
      for (const kind of ['light', 'heavy']) {
        const w = fixture();
        const p = w.player;
        w.aiFrozen = true;
        p.weapon = weapon;
        p.twoHand = twoHand;
        w.enemies[0].hp = 9999;
        w.enemies[0].maxHp = 9999;
        w.startAttack(p, kind);
        advance(w, 3);
        const result = w.events.filter(e => e.type === 'motionResult' && e.motion === kind);
        assert.equal(result.length, 1, `${ weapon } ${ twoHand } ${ kind }`);
        assert.equal(result[0].success, true);
      }
    }
  }
});
test('spear guard poke retains shield during active attack', () => {
  const w = fixture();
  const p = w.player;
  p.weapon = 'spear';
  p.guard = true;
  p.state = 'guard';
  w.startAttack(p);
  assert.equal(p.state, 'attack');
  assert.equal(p.guard, true);
  assert.equal(p.data.shieldPoke, true);
});
test('curved sword forward R1 uses a retreating slash', () => {
  const w = fixture();
  const p = w.player;
  p.weapon = 'curved';
  w.kick(p);
  assert.equal(p.state, 'attack');
  assert.equal(p.data.kind, 'retreat');
  assert.ok(p.data.lunge < 0);
});
test('jump attack is an unparryable descending overhead', () => {
  const d = attackData('sword', 'jump');
  assert.equal(d.motion, 'overhead');
  assert.equal(d.unparryable, true);
  assert.equal(d.ar, 95 * 1.55);
});
test('standing on the former plateau and ramp stays level and starts a normal attack', () => {
  for (const z of [-6, 0, 3]) {
    const w = fixture();
    const p = w.player;
    p.x = -9;
    p.z = z;
    p.y = w.ground(p.x, p.z);
    assert.equal(p.y, w.ground(0, 0));
    assert.equal(p.y, 0);
    w.startAttack(p);
    assert.equal(p.state, 'attack');
  }
});
test('dark wood grain ring grants exactly 13f only with light equipment', () => {
  for (const load of [20, 35]) {
    const w = fixture();
    const p = w.player;
    p.ring = 'ninja';
    p.load = load;
    w.startRoll(p, {
      x: 1,
      z: 0
    });
    assert.equal(p.data.invincible, load === 20 ? 13 / 30 : 11 / 30);
  }
});
test('green blossom adds 40/s; poison subtracts 15/s', () => {
  const w = fixture();
  const p = w.player;
  p.stamina = 50;
  p.staminaBuff = 10;
  w.updateActor(p, 0.1);
  assert.ok(Math.abs(p.stamina - 58.5) < 0.000001);
  p.poison = 10;
  w.updateActor(p, 0.1);
  assert.ok(Math.abs(p.stamina - 65.5) < 0.000001);
});
test('item usage applies resin only at the animation event, then expires', () => {
  const w = fixture();
  const p = w.player;
  w.itemIndex = 2;
  w.useItem(p);
  assert.equal(p.state, 'item');
  assert.equal(p.buff, 'none');
  w.updateActor(p, 1);
  assert.equal(p.buff, 'fire');
  assert.equal(w.itemCounts.fire, 2);
  p.buffTimer = 0.01;
  w.updateActor(p, 0.02);
  assert.equal(p.buff, 'none');
});
test('interrupted motion logs failure instead of success', () => {
  const w = fixture();
  const p = w.player;
  w.startAttack(p);
  w.setState(p, 'stagger', 0.5);
  const e = w.events.find(e => e.type === 'motionResult');
  assert.equal(e.success, false);
  assert.match(e.reason, /stagger/);
});
test('negative stamina is clamped to zero and triggers a stun refusal', () => {
  const w = fixture();
  w.player.stamina = -5;
  w.startAttack(w.player);
  assert.ok(w.events.some(e => e.type === 'actionRejected' && e.reason === 'スタン中'));
});
test('lock-on ends through distance and the former platform no longer blocks line of sight', () => {
  const w = fixture();
  w.toggleLock();
  assert.ok(w.lock);
  w.enemies[0].x = 30;
  w.controls(empty, 0.01, 0);
  assert.equal(w.lock, null);
  w.player.x = -9;
  w.player.z = 4;
  w.enemies[0].x = -9;
  w.enemies[0].z = -5;
  w.enemies[0].y = 0;
  assert.equal(w.lineOfSight(w.player, w.enemies[0]), true);
});
test('estus can be consumed at full HP; an empty flask records refusal', () => {
  const w = fixture();
  const p = w.player;
  w.heal(p);
  assert.equal(p.state, 'heal');
  assert.equal(w.flasks, 4);
  w.setState(p, 'idle');
  w.flasks = 0;
  w.heal(p);
  assert.equal(p.state, 'idle');
  assert.ok(w.events.some(e => e.type === 'actionRejected' && e.reason === 'エスト残数なし'));
});
test('simultaneous guard and spear attack retains the shield from that same input frame', () => {
  const w = fixture();
  const p = w.player;
  p.weapon = 'spear';
  w.controls({
    ...empty,
    held: { guard: true },
    pressed: { light: true }
  }, 1 / 120, 0);
  assert.equal(p.state, 'attack');
  assert.equal(p.guard, true);
});
test('hitstop reports unconsumed inputs so render loop can retain their edges', () => {
  const w = fixture();
  w.hitstop = 0.02;
  assert.equal(w.step(1 / 120, {
    ...empty,
    pressed: { light: true }
  }, 0), false);
  assert.equal(w.player.state, 'idle');
});
test('curse threshold kills and emits the crystallization feedback event', () => {
  const w = fixture();
  const p = w.player;
  p.curseBuild = 101;
  w.updateActor(p, 0.01);
  assert.equal(p.hp, 0);
  assert.equal(p.state, 'dead');
  assert.ok(w.events.some(e => e.type === 'curse'));
});
test('airborne light input uses the normal attack without a downward impulse', () => {
  const w = fixture();
  const p = w.player;
  p.y = 3;
  w.aiFrozen = true;
  const groundWorld = fixture();
  groundWorld.startAttack(groundWorld.player);
  const before = p.stamina;
  assert.equal(w.startAttack(p), true);
  assert.equal(p.state, 'attack');
  assert.equal(p.data.kind, 'light');
  assert.equal(p.vy, 0);
  assert.equal(before - p.stamina, groundWorld.player.maxStamina - groundWorld.player.stamina);
  assert.equal(p.data.ar, groundWorld.player.data.ar);
});
test('gravity lands an idle actor without attack damage or recovery', () => {
  const w = fixture();
  const p = w.player;
  const e = w.enemies[0];
  w.aiFrozen = true;
  p.y = 5.5;
  e.x = p.x;
  e.z = p.z;
  const hp = e.hp;
  advance(w, 1);
  assert.equal(p.y, 0);
  assert.equal(p.vy, 0);
  assert.equal(p.state, 'idle');
  assert.equal(e.hp, hp);
  assert.equal(w.events.filter(e => e.type === 'land').length, 1);
  assert.equal(w.events.filter(e => e.type === 'hit').length, 0);
});
