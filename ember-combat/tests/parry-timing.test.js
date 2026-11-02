import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CombatWorld,
  actor
} from '../src/combat/world.js';
import { WEAPONS } from '../src/data/combat.js';
import { incomingParryCue } from '../src/combat/parry-timing.js';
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

function fixture(weapon = 'sword', kind = 'light', combo = 0, range = 1.5) {
  const w = new CombatWorld();
  w.aiFrozen = true;
  Object.assign(w.player, {
    x: 0,
    z: 0,
    angle: 0
  });
  Object.assign(w.enemies[0], {
    x: 0,
    z: range,
    angle: Math.PI,
    weapon,
    combo,
    comboUntil: 10
  });
  w.startAttack(w.enemies[0], kind);
  return w;
}
const tick = (w, parry = false) => w.step(STEP, {
  ...empty,
  pressed: parry ? { parry: true } : {}
}, 0);
test('every orange input tick parries the real strike for every weapon, combo and light/heavy attack', () => {
  for (const weapon of Object.keys(WEAPONS).filter(id => WEAPONS[id].inputMapping === 'legacy')) {
    for (const kind of ['light', 'heavy']) {
      for (const combo of [0, 1]) {
        const baseline = fixture(weapon, kind, combo);
        const orange = [];
        for (let i = 0; i < 150 && baseline.player.hp === baseline.player.maxHp; i++) {
          const cue = incomingParryCue(baseline);
          if (cue?.phase === 'ready') {
            orange.push(i);
          }
          tick(baseline);
        }
        assert.equal(orange.length, 36, `${ weapon }/${ kind }/${ combo }: 300ms input window at 120Hz`);
        for (const inputTick of orange) {
          const w = fixture(weapon, kind, combo);
          for (let i = 0; i < inputTick; i++) {
            tick(w);
          }
          tick(w, true);
          for (let i = 0; i < 120 && !w.events.some(e => e.type === 'parry'); i++) {
            tick(w);
          }
          assert.ok(w.events.some(e => e.type === 'parry'), `${ weapon }/${ kind }/${ combo }: orange tick ${ inputTick }`);
          assert.equal(w.player.hp, w.player.maxHp);
        }
      }
    }
  }
});
test('yellow and red input ticks do not parry and the real attack damages the player', () => {
  for (const phase of ['wait', 'danger']) {
    const w = fixture();
    for (let i = 0; i < 120 && incomingParryCue(w)?.phase !== phase; i++) {
      tick(w);
    }
    assert.equal(incomingParryCue(w)?.phase, phase);
    tick(w, true);
    for (let i = 0; i < 120; i++) {
      tick(w);
    }
    assert.ok(w.player.hp < w.player.maxHp, phase);
    assert.ok(!w.events.some(e => e.type === 'parry'), phase);
  }
});
test('lunge reach and side-on slashes predict the same contact tick as real combat', () => {
  for (const range of [1.5, 2.5]) {
    for (const offset of [-0.4, 0, 0.4]) {
      const w = fixture('sword', 'light', 0, range);
      w.player.x = offset;
      const cue = incomingParryCue(w);
      assert.ok(cue);
      for (let i = 0; i < 120 && w.player.hp === w.player.maxHp; i++) {
        tick(w);
      }
      assert.ok(w.player.hp < w.player.maxHp);
      assert.ok(Math.abs(w.enemies[0].time - cue.impact) < 1e-8);
      assert.equal(incomingParryCue(w), null, 'resolved strike disappears immediately');
    }
  }
});
test('idle, missed, interrupted, unparryable and unavailable situations show no cue', () => {
  const cases = [
    w => w.setState(w.enemies[0], 'idle'),
    w => {
      w.enemies[0].z = 10;
    },
    w => w.setState(w.enemies[0], 'stagger', 0.5),
    w => {
      w.enemies[0].data.unparryable = true;
    },
    w => {
      w.enemies[0].data.hit.add(w.player.id);
    },
    w => {
      w.player.twoHand = true;
    },
    w => {
      w.player.shield = 'tower';
    },
    w => {
      w.player.stamina = 0;
    },
    w => {
      w.player.hp = 0;
    },
    w => {
      w.finished = true;
    },
    w => w.startRoll(w.player, {
      x: 0,
      z: 1
    })
  ];
  for (const modify of cases) {
    const w = fixture();
    modify(w);
    assert.equal(incomingParryCue(w), null);
  }
});
test('every orange input tick parries from any facing even with terrain blocking line of sight', () => {
  for (const angle of [
      0,
      Math.PI / 2,
      Math.PI,
      -Math.PI / 2
    ]) {
    for (const blocked of [false, true]) {
      const setup = () => {
        const w = fixture();
        w.player.angle = angle;
        if (blocked) {
          w.ground = (x, z) => z > 0.1 && z < 0.2 ? 2 : 0;
          assert.equal(w.lineOfSight(w.player, w.enemies[0]), false);
        }
        return w;
      };
      const baseline = setup();
      const orange = [];
      assert.ok(incomingParryCue(baseline), `facing ${ angle }, blocked ${ blocked }`);
      for (let i = 0; i < 150 && baseline.player.hp === baseline.player.maxHp; i++) {
        if (incomingParryCue(baseline)?.phase === 'ready') {
          orange.push(i);
        }
        tick(baseline);
      }
      assert.equal(orange.length, 36);
      for (const inputTick of orange) {
        const w = setup();
        for (let i = 0; i < inputTick; i++) {
          tick(w);
        }
        tick(w, true);
        for (let i = 0; i < 120 && !w.events.some(e => e.type === 'parry'); i++) {
          tick(w);
        }
        assert.ok(w.events.some(e => e.type === 'parry'), `facing ${ angle }, blocked ${ blocked }, tick ${ inputTick }`);
        assert.equal(w.player.hp, w.player.maxHp);
      }
    }
  }
});
test('simultaneous enemies select the earliest impending strike', () => {
  const w = fixture('greatsword', 'heavy');
  const fast = actor('spear', 0, 1.5, { angle: Math.PI });
  w.enemies.push(fast);
  w.startAttack(fast);
  assert.equal(incomingParryCue(w).id, fast.id);
});
test('reading the cue never changes combat state or emits events', () => {
  const w = fixture();
  const before = JSON.stringify(w, (_, value) => value instanceof Set ? [...value] : value);
  incomingParryCue(w);
  assert.equal(JSON.stringify(w, (_, value) => value instanceof Set ? [...value] : value), before);
});
