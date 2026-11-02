import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CombatWorld } from '../src/combat/world.js';
import { BLACK_KNIGHT_ATTACKS } from '../src/data/black-knight.js';
import { attackFrame } from '../src/combat/attack-motion.js';
import { incomingParryCue } from '../src/combat/parry-timing.js';
import { installParryRiposteAssist } from '../src/patches/parry-riposte-assist.js';
import { facing } from '../src/core/math.js';
const STEP = 1 / 120;
const empty = {
  move: {
    x: 0,
    y: 0
  },
  held: {},
  pressed: {},
  released: {}
};

function fixture(id, {range = id === 'running' ? 5.3 : 0.85, offset = 0, face = 0, x = 0, z = 0, angle = 0, locked = true, contact = 0, assist = false} = {}) {
  const w = new CombatWorld({ mode: 'blackKnight' });
  const p = w.player;
  const e = w.enemies[0];
  if (assist) {
    installParryRiposteAssist(w);
  }
  w.aiFrozen = true;
  Object.assign(e, {
    x,
    z,
    angle
  });
  Object.assign(p, {
    x: x + Math.sin(angle + offset) * range,
    z: z + Math.cos(angle + offset) * range,
    hp: 10000,
    maxHp: 10000,
    stamina: 1000,
    maxStamina: 1000
  });
  p.y = w.ground(p.x, p.z);
  e.y = w.ground(e.x, e.z);
  p.angle = facing(p, e) + face;
  if (locked) {
    w.lock = e;
  }
  w.startBlackKnightAttack(e, id);
  for (const window of e.data.windows?.slice(0, contact) || []) {
    window.hit.add(p.id);
  }
  w.events = [];
  return w;
}

function tick(w, parry = false) {
  w.step(STEP, {
    ...empty,
    pressed: parry ? { parry: true } : {}
  });
}

function readyTicks(id, options) {
  const w = fixture(id, options);
  const times = [];
  for (let i = 0; i < 740 && w.player.hp === w.player.maxHp; i++) {
    const cue = incomingParryCue(w);
    if (cue?.phase === 'ready' && cue.canInput) {
      times.push(i);
    }
    tick(w);
  }
  return times;
}

function assertReadyParries(id, options, times) {
  for (const inputTick of times) {
    const w = fixture(id, options);
    for (let i = 0; i < inputTick; i++) {
      tick(w);
    }
    const cue = incomingParryCue(w);
    assert.equal(cue?.phase, 'ready');
    tick(w, true);
    for (let i = 0; i < 120 && !w.events.some(e => e.type === 'parry'); i++) {
      tick(w);
    }
    assert.ok(w.events.some(e => e.type === 'parry'), `${ id } ${ JSON.stringify(options) } at input tick ${ inputTick }`);
    assert.equal(w.player.hp, w.player.maxHp);
  }
}
for (const id of Object.keys(BLACK_KNIGHT_ATTACKS)) {
  const contacts = id === 'combo' ? 4 : 1;
  for (let contact = 0; contact < contacts; contact++) {
    test(`${ id } contact ${ contact + 1 }: every orange tick really parries, including with the live assist installed`, () => {
      const options = {
        contact,
        assist: true
      };
      const times = readyTicks(id, options);
      assert.ok(times.length >= 35, `${ id }/${ contact }: must retain a full valid parry window`);
      assertReadyParries(id, options, times);
    });
  }
}
test('a thrust outside the shield front can parry while a thrust past the target still misses', () => {
  for (const id of ['stab', 'charged']) {
    const w = fixture(id, {
      range: 0.4,
      offset: -0.2,
      face: 1.2,
      locked: false
    });
    const before = id === 'stab' ? 43 : 134;
    for (let i = 0; i < before; i++) {
      tick(w);
    }
    if (id === 'stab') {
      assert.equal(incomingParryCue(w)?.phase, 'ready');
    } else {
      assert.equal(incomingParryCue(w), null);
    }
    tick(w, true);
    for (let i = 0; i < 120; i++) {
      tick(w);
    }
    assert.equal(w.events.some(e => e.type === 'parry'), id === 'stab');
    assert.equal(w.player.hp, w.player.maxHp);
  }
});
test('a narrow thrust pushed past the target near a wall shows no imaginary contact', () => {
  const w = fixture('stab', {
    range: 0.75,
    offset: -0.2,
    z: 10.8
  });
  for (let i = 0; i < 43; i++) {
    tick(w);
  }
  assert.equal(incomingParryCue(w), null);
  tick(w, true);
  for (let i = 0; i < 120; i++) {
    tick(w);
  }
  assert.equal(w.player.hp, w.player.maxHp);
  assert.ok(!w.events.some(e => e.type === 'parry'));
});
test('all seven attacks keep every advertised orange input valid near walls, slopes and off-center positions', () => {
  let checks = 0;
  for (const id of Object.keys(BLACK_KNIGHT_ATTACKS)) {
    for (const options of [
        {
          range: id === 'running' ? 5.3 : 1.35,
          offset: 0.15
        },
        {
          range: id === 'running' ? 5.3 : 1.35,
          offset: -0.15
        },
        {
          range: 0.75,
          z: 10.8,
          offset: 0.2
        },
        {
          range: 1.35,
          x: -9,
          z: 0
        },
        {
          range: 1.35,
          x: -9,
          z: 2.5,
          angle: Math.PI
        },
        {
          range: 0.75,
          offset: -0.15,
          face: 1.2,
          locked: false
        },
        {
          range: 0.75,
          offset: 0.15,
          face: -1.2,
          locked: false
        }
      ]) {
      const times = readyTicks(id, options);
      checks += times.length;
      assertReadyParries(id, options, times);
    }
  }
  assert.ok(checks > 500, `must exercise actual contacts across the arena: ${ checks }`);
});
test('predicted contact time matches the live hit after body separation and ground movement', () => {
  for (const id of Object.keys(BLACK_KNIGHT_ATTACKS)) {
    const w = fixture(id, {
      range: id === 'running' ? 5.3 : 0.75,
      offset: 0.1,
      x: -9,
      z: 0
    });
    let cue;
    for (let i = 0; i < 400; i++) {
      cue = incomingParryCue(w);
      if (cue?.phase === 'ready') {
        break;
      }
      tick(w);
    }
    if (!cue) {
      continue;
    }
    for (let i = 0; i < 150 && w.player.hp === w.player.maxHp; i++) {
      tick(w);
    }
    assert.ok(w.player.hp < w.player.maxHp, id);
    assert.ok(Math.abs(w.enemies[0].time - cue.impact) < 1e-8, `${ id }: ${ w.enemies[0].time } vs ${ cue.impact }`);
    assert.equal(attackFrame(w.enemies[0].data, cue.impact).hit.has(w.player.id), true);
  }
});
