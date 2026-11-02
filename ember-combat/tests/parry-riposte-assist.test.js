import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CombatWorld,
  actor
} from '../src/combat/world.js';
import {
  distance,
  angleDelta,
  facing,
  segmentDistance
} from '../src/core/math.js';
import { installParryRiposteAssist } from '../src/patches/parry-riposte-assist.js';
const DT = 1 / 120;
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
const hit = {
  ar: 95,
  poise: 20,
  kind: 'light',
  bleed: 0
};

function fixture(options = {}) {
  const w = new CombatWorld({
    encounter: 'group',
    ...options
  });
  const p = w.player;
  const [target, other, distant] = w.enemies;
  Object.assign(p, {
    x: 0,
    z: 0,
    angle: 0
  });
  Object.assign(target, {
    x: 0,
    z: 3,
    angle: Math.PI,
    hp: 9999,
    maxHp: 9999
  });
  if (other) {
    Object.assign(other, {
      x: 5,
      z: 0
    });
  }
  if (distant) {
    Object.assign(distant, {
      x: -5,
      z: 0
    });
  }
  w.aiFrozen = true;
  const remove = installParryRiposteAssist(w);
  return {
    w,
    p,
    target,
    other,
    remove
  };
}

function parry(w, target) {
  w.setState(w.player, 'parry', 0.8);
  w.player.time = 0.1;
  assert.equal(w.hit(target, w.player, hit), true);
  assert.equal(target.state, 'parried');
  w.hitstop = 0;
}

function ready(w) {
  w.setState(w.player, 'idle');
}

function press(w, extra = {}) {
  w.step(DT, {
    ...empty,
    ...extra,
    pressed: { light: true }
  }, 0);
}

function advance(w, seconds, input = empty) {
  for (let i = 0; i < Math.ceil(seconds / DT); i++) {
    w.step(DT, input, 0);
  }
}
test('RB approaches the parried enemy across distance, facing and height errors before a single riposte hit', () => {
  const {w, p, target} = fixture();
  parry(w, target);
  ready(w);
  Object.assign(p, {
    x: 7,
    z: -4,
    y: 3,
    angle: -1.8
  });
  const from = { ...p };
  assert.equal(w.lock, null);
  press(w);
  assert.equal(p.state, 'critical');
  assert.equal(p.data.target, target);
  assert.equal(target.state, 'victim');
  assert.ok(distance(p, from) < 1, 'approach is interpolated');
  assert.ok(distance(p, target) > 1.65, 'attack is reserved before reaching the old range');
  advance(w, 0.64);
  assert.ok(Math.abs(distance(p, target) - 1.05) < 1e-9);
  assert.equal(p.y, target.y);
  assert.ok(Math.abs(angleDelta(p.angle, facing(p, target))) < 1e-9);
  assert.equal(target.hp, target.maxHp, 'damage waits for approach and stab timing');
  advance(w, 2.9);
  assert.equal(w.events.filter(e => e.type === 'hit' && e.id === target.id && e.critical).length, 1);
  assert.equal(w.lock, target);
});
test('a successful parry overrides a different lock and a nearby backstab candidate', () => {
  const {w, p, target, other} = fixture();
  parry(w, target);
  ready(w);
  Object.assign(other, {
    x: 0,
    z: 1,
    angle: 0
  });
  w.lock = other;
  press(w);
  assert.equal(p.data.kind, 'riposte');
  assert.equal(p.data.target, target);
  assert.equal(other.hp, other.maxHp);
  assert.equal(w.lock, target);
  w.lock = other;
  advance(w, 3.3);
  assert.equal(w.lock, target);
  assert.ok(w.events.some(e => e.type === 'lock' && e.id === target.id));
});
test('early RB is retained through parry recovery and beats forward-tap kick and sprint', () => {
  for (const sprint of [false, true]) {
    const {w, p, target} = fixture();
    parry(w, target);
    if (sprint) {
      w.dodgeHold = 0.5;
    }
    press(w, {
      move: {
        x: 0,
        y: -1
      },
      held: sprint ? { dodge: true } : {}
    });
    assert.equal(w.buffer.action, 'light');
    advance(w, 0.75);
    assert.equal(p.state, 'critical');
    assert.equal(p.data.target, target);
    assert.ok(!w.events.some(e => e.type === 'motionStarted' && e.motion === 'kick'));
  }
});
test('the most recent player parry wins over enemy array order', () => {
  const {w, p, target, other} = fixture();
  w.setState(target, 'parried', 2.6, { parriedBy: p.id });
  w.setState(other, 'parried', 2.6, { parriedBy: p.id });
  press(w);
  assert.equal(p.data.target, other);
  assert.equal(target.state, 'parried');
});
test('expired, interrupted, dead and foreign parry openings do not trigger assistance', () => {
  for (const condition of ['expired', 'interrupted', 'dead', 'foreign']) {
    const {w, p, target} = fixture();
    parry(w, target);
    ready(w);
    if (condition === 'expired') {
      w.updateActor(target, 2.7);
    }
    if (condition === 'interrupted') {
      w.setState(target, 'idle');
    }
    if (condition === 'dead') {
      target.hp = 0;
      w.kill(target);
    }
    if (condition === 'foreign') {
      target.data.parriedBy = -1;
    }
    press(w);
    assert.equal(p.state, 'attack', condition);
    assert.ok(!w.events.some(e => e.type === 'riposteApproach'), condition);
  }
});
test('parry success still needs RB and a later stun prevents an ordinary riposte', () => {
  const {w, p, target} = fixture();
  parry(w, target);
  advance(w, 1);
  assert.equal(p.state, 'idle');
  assert.equal(target.state, 'parried');
  p.stamina = 0;
  press(w);
  assert.equal(target.state, 'parried');
  assert.equal(p.state, 'idle');
  assert.ok(w.events.some(e => e.type === 'stunStarted'));
  assert.equal(p.stamina, 0);
});
test('other enemies yield sideways from the route and final staging position, then resume AI', () => {
  const {w, p, target, other} = fixture();
  parry(w, target);
  ready(w);
  target.z = 7;
  const from = {
    x: p.x,
    z: p.z
  };
  const to = {
    x: 0,
    z: 5.95
  };
  Object.assign(other, {
    x: 0,
    z: 3
  });
  const extra = actor('hollow', 0.1, 6.1);
  w.enemies.push(extra);
  const untouched = actor('hollow', 7, 7);
  w.enemies.push(untouched);
  press(w);
  advance(w, 0.7);
  for (const e of [other, extra]) {
    assert.ok(segmentDistance(e, from, to) >= 1.2, 'route is clear');
    assert.ok(distance(e, p) >= 0.8, 'player staging area is clear');
    assert.ok(distance(e, target) >= 0.8, 'victim staging area is clear');
    assert.equal(e.hp, e.maxHp);
  }
  assert.deepEqual([
    untouched.x,
    untouched.z
  ], [7, 7]);
  advance(w, 3);
  w.aiFrozen = false;
  other.brain = 10;
  const before = { ...other };
  advance(w, 0.1);
  assert.ok(distance(other, before) > 0, 'yield lock ends with the animation');
});
test('approach and riposte stay protected from attacks by the other enemy', () => {
  const {w, p, target, other} = fixture();
  parry(w, target);
  ready(w);
  press(w);
  for (let i = 0; i < 240; i++) {
    assert.ok(w.invulnerable(p));
    assert.equal(w.hit(other, p, {
      ...hit,
      ar: 1000,
      unparryable: true
    }), false);
    w.step(DT, empty, 0);
  }
  assert.equal(p.hp, p.maxHp);
});
test('a crowd clears both legs of an angled route near the arena wall', () => {
  const {w, p, target} = fixture();
  parry(w, target);
  ready(w);
  Object.assign(p, {
    x: 10.9,
    z: -4
  });
  Object.assign(target, {
    x: 10.9,
    z: 5,
    angle: Math.PI / 2
  });
  const from = { ...p };
  const blockers = [
    actor('hollow', 10.9, 0),
    actor('hollow', 10.9, 3),
    actor('hollow', 10.8, 5)
  ];
  w.enemies.push(...blockers);
  press(w);
  advance(w, 0.7);
  for (const enemy of blockers) {
    assert.ok(segmentDistance(enemy, from, p) >= 1.2);
    assert.ok(segmentDistance(enemy, p, target) >= 1.2);
    assert.ok(Math.abs(enemy.x) <= 11.5 && Math.abs(enemy.z) <= 11.5);
  }
  for (let i = 0; i < blockers.length; i++) {
    for (let j = i + 1; j < blockers.length; j++) {
      assert.ok(distance(blockers[i], blockers[j]) >= 0.7);
    }
  }
});
test('status timers continue during approach and a victim dying early is not resurrected', () => {
  const {w, p, target} = fixture();
  parry(w, target);
  ready(w);
  press(w);
  p.buffTimer = 10;
  p.buff = 'fire';
  advance(w, 0.1);
  assert.ok(p.buffTimer < 9.91, 'only the motion clock pauses');
  target.hp = 0;
  w.kill(target);
  advance(w, 1);
  assert.equal(target.state, 'dead');
  assert.equal(p.state, 'idle');
  assert.ok(!w.events.some(e => e.type === 'hit' && e.critical));
  assert.notEqual(w.lock, target);
});
test('elevated target and arena edge keep both actors aligned and inside the arena', () => {
  for (const location of [
      {
        x: -9,
        z: -6
      },
      {
        x: 11.4,
        z: 11.4
      }
    ]) {
    const {w, p, target} = fixture();
    parry(w, target);
    ready(w);
    Object.assign(target, location, { angle: Math.PI / 4 });
    target.y = w.ground(target.x, target.z);
    press(w);
    advance(w, 0.7);
    assert.ok(Math.abs(distance(p, target) - 1.05) < 1e-9);
    assert.equal(p.y, target.y);
    for (const a of [p, target]) {
      assert.ok(Math.abs(a.x) <= 11.5 && Math.abs(a.z) <= 11.5);
      assert.ok(a.y >= w.ground(a.x, a.z));
    }
  }
});
test('a lethal assisted riposte falls back to a live enemy; last kill clears lock', () => {
  for (const last of [false, true]) {
    const {w, p, target} = fixture();
    parry(w, target);
    ready(w);
    if (last) {
      w.enemies = [target];
    }
    target.hp = 1;
    press(w);
    advance(w, 3.3);
    assert.equal(target.hp, 0);
    assert.equal(p.state, 'idle');
    if (last) {
      assert.equal(w.lock, null);
      assert.ok(w.finished);
    } else {
      assert.ok(w.lock?.hp > 0);
      assert.notEqual(w.lock, target);
    }
  }
});
test('reset clears approach and yielding reservations', () => {
  const {w, target, other} = fixture();
  parry(w, target);
  ready(w);
  Object.assign(other, {
    x: 0,
    z: 1
  });
  press(w);
  w.reset({ encounter: 'hollow' });
  advance(w, 0.1);
  assert.equal(w.player.state, 'idle');
  assert.equal(w.lock, null);
  assert.equal(target.state, 'victim', 'old actors are no longer updated');
  assert.ok(!w.events.some(e => e.type === 'riposteYield'));
});
test('install is idempotent, uninstall restores exact methods, and reinstall works', () => {
  const w = new CombatWorld();
  const methods = [
    'startAttack',
    'startCritical',
    'setState',
    'queue',
    'controls',
    'ai',
    'updateActor',
    'step',
    'reset'
  ];
  const before = methods.map(name => w[name]);
  const remove = installParryRiposteAssist(w);
  assert.equal(installParryRiposteAssist(w), remove);
  remove();
  remove();
  assert.deepEqual(methods.map(name => w[name]), before);
  for (const name of methods) {
    assert.equal(Object.hasOwn(w, name), false);
  }
  const detachAgain = installParryRiposteAssist(w);
  const reinstalledAttack = w.startAttack;
  remove();
  assert.equal(w.startAttack, reinstalledAttack);
  assert.notEqual(w.startAttack, before[0]);
  detachAgain();
});
test('disabled, detached and unpatched worlds keep the original range restriction', () => {
  for (const variant of ['disabled', 'detached', 'original']) {
    const w = new CombatWorld({ encounter: 'hollow' });
    const p = w.player;
    const target = w.enemies[0];
    Object.assign(p, {
      x: 0,
      z: 0,
      angle: 0
    });
    Object.assign(target, {
      x: 0,
      z: 3,
      angle: Math.PI
    });
    if (variant === 'disabled') {
      installParryRiposteAssist(w, { enabled: false });
    }
    if (variant === 'detached') {
      installParryRiposteAssist(w)();
    }
    parry(w, target);
    ready(w);
    press(w);
    assert.equal(p.state, 'attack', variant);
  }
});
test('uninstall during approach aligns safely and lets the original critical finish', () => {
  const {w, p, target, remove} = fixture();
  parry(w, target);
  ready(w);
  press(w);
  remove();
  assert.ok(Math.abs(distance(p, target) - 1.05) < 1e-9);
  advance(w, 3);
  assert.equal(p.state, 'idle');
  assert.equal(w.events.filter(e => e.type === 'hit' && e.critical).length, 1);
});
test('ordinary attacks and backstabs retain original behavior with the patch installed', () => {
  const {w, p, target} = fixture();
  w.enemies = [target];
  press(w);
  assert.equal(p.state, 'attack');
  ready(w);
  Object.assign(target, {
    x: 0,
    z: 1.5,
    angle: 0
  });
  press(w);
  assert.equal(p.data.kind, 'backstab');
  assert.ok(!w.events.some(e => e.type === 'riposteApproach'));
});
