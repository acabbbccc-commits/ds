import { REFERENCE_ATTACK_SCALE } from '../src/data/combat-balance.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CombatWorld } from '../src/combat/world.js';
import {
  KNIGHT_ENEMIES,
  KNIGHT_ATTACKS
} from '../src/data/knights.js';
import { damage } from '../src/data/combat.js';
import { Rig } from '../src/render/rig.js';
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

function fixture(type, id) {
  const w = new CombatWorld({
    mode: 'knight',
    knightVariant: type
  });
  const e = w.enemies[0];
  const p = w.player;
  w.aiFrozen = true;
  e.x = e.z = 0;
  e.angle = 0;
  p.x = 0;
  p.z = id === 'shot' || id === 'greatShot' ? 8 : id === 'charge' ? 3.5 : id === 'runningSlash' || id === 'lunge' ? 4.8 : 1.25;
  p.angle = Math.PI;
  p.hp = p.maxHp = 30000;
  p.stamina = p.maxStamina = 5000;
  p.regenDelay = 50;
  if (id) {
    w.startKnightAttack(e, id);
  }
  w.drainEvents();
  return {
    w,
    e,
    p
  };
}

function run(w, time, held = {}) {
  for (let t = 0; t < time; t += STEP) {
    w.step(STEP, {
      ...empty,
      held
    });
  }
  return w.drainEvents();
}
test('all eight loadouts and every regional HP/reward spawn and reset correctly', () => {
  assert.equal(Object.keys(KNIGHT_ENEMIES).length, 8);
  for (const [type, spec] of Object.entries(KNIGHT_ENEMIES)) {
    for (const region of spec.regions) {
      const w = new CombatWorld({
        mode: 'knight',
        knightVariant: type,
        knightRegion: region.id
      });
      const e = w.enemies[0];
      assert.equal(e.type, type);
      assert.equal(e.hp, region.hp);
      assert.equal(e.soulReward, region.souls);
      w.hit(w.player, e, {
        ar: 100000,
        poise: 1000,
        staminaDamage: 100
      });
      assert.equal(w.souls, region.souls);
      w.kill(e);
      assert.equal(w.souls, region.souls);
      w.reset();
      assert.equal(w.enemies[0].hp, region.hp);
      const normal = new CombatWorld({
        encounter: type,
        knightRegion: region.id
      });
      assert.equal(normal.enemies.length, 1);
      assert.equal(normal.enemies[0].hp, region.hp);
    }
  }
});
test('a combo never cuts off a contact or recovery to begin the next preparation', () => {
  for (const [type, moves] of Object.entries(KNIGHT_ATTACKS)) {
    for (const [id, move] of Object.entries(moves)) {
      if (!move.sequence) {
        continue;
      }
      for (let i = 1; i < move.sequence.length; i++) {
        const previous = move.sequence[i - 1];
        assert.ok(move.sequence[i].start >= previous.start + previous.windup + previous.active + previous.recovery - 1e-8, `${ type }/${ id }: contact ${ i } is truncated`);
      }
      const last = move.sequence.at(-1);
      assert.ok(Math.abs(move.duration - last.start - last.windup - last.active - last.recovery) < 1e-8, `${ type }/${ id }: final recovery must finish`);
    }
  }
});
for (const [type, moves] of Object.entries(KNIGHT_ATTACKS)) {
  test(`${ type }: each attack resolves every contact, while stance and switch do no damage`, () => {
    for (const [id, move] of Object.entries(moves)) {
      const {w, e, p} = fixture(type, id);
      const events = run(w, e.duration + 1.2);
      const hits = events.filter(v => v.type === 'hit' && v.id === p.id);
      const expected = move.parryStance || move.switchToMelee ? 0 : move.sequence?.length || 1;
      assert.equal(hits.length, expected, `${ type }/${ id }: ${ JSON.stringify(hits) }`);
      if (expected) {
        const powers = move.sequence?.map((s, i) => s.ar ?? move.powers?.[i] ?? move.ar) || [move.ar];
        assert.deepEqual(hits.map(v => v.damage), powers.map(ar => Math.round(ar * REFERENCE_ATTACK_SCALE)), `${ type }/${ id }: attack power must use the reference conversion`);
      }
    }
  });
  test(`${ type }: guard, shield penetration and parry flags match real combat`, () => {
    for (const [id, move] of Object.entries(moves)) {
      if (move.parryStance || move.switchToMelee) {
        continue;
      }
      const {w, e, p} = fixture(type, id);
      const events = run(w, e.duration + 1.2, { guard: true });
      if (move.unguardable) {
        assert.ok(p.hp < p.maxHp, `${ type }/${ id }: must penetrate guard`);
      } else {
        assert.equal(p.hp, p.maxHp, `${ type }/${ id }: must be blockable`);
        assert.ok(p.stamina < 5000);
        assert.equal(events.filter(v => v.type === 'block').length, move.sequence?.length || 1);
      }
      if (move.unparryable) {
        assert.equal(incomingParryCue(fixture(type, id).w), null);
        continue;
      }
      const f = fixture(type, id);
      let cue;
      for (let i = 0; i < 1200; i++) {
        cue = incomingParryCue(f.w);
        if (cue?.phase === 'ready') {
          break;
        }
        f.w.step(STEP, empty);
      }
      assert.equal(cue?.phase, 'ready', `${ type }/${ id }: no parry window`);
      f.w.step(STEP, {
        ...empty,
        pressed: { parry: true }
      });
      const parries = run(f.w, 0.8);
      assert.ok(parries.some(v => v.type === 'parry'), `${ type }/${ id }: cue must correspond to a real parry`);
      assert.equal(f.p.hp, f.p.maxHp);
    }
  });
  test(`${ type }: every animation has finite joints and preserves a real weapon model`, () => {
    const {w, e} = fixture(type);
    const rig = new Rig(e);
    for (const [id, move] of Object.entries(moves)) {
      w.setState(e, 'idle');
      w.startKnightAttack(e, id);
      for (let t = 0; t <= move.duration; t += 1 / 15) {
        e.time = t;
        rig.update(1 / 15, t);
        rig.root.updateMatrixWorld(true);
        rig.root.traverse(o => assert.ok(o.matrixWorld.elements.every(Number.isFinite), `${ type }/${ id }: ${ o.name }`));
      }
      assert.ok(rig.knightMelee.children.length > 0);
    }
    rig.dispose();
  });
}
test('rapier parry stance waits, rejects frontal melee, and lands its conditional riposte', () => {
  const {w, e, p} = fixture('balderRapier', 'parryStance');
  run(w, e.data.parryOpen + 0.18);
  const before = p.hp;
  assert.equal(p.hp, before);
  assert.equal(e.data.attackId, 'parryStance');
  w.hit(p, e, {
    ar: 120,
    poise: 20,
    staminaDamage: 50
  });
  assert.equal(p.state, 'parried');
  assert.equal(e.data.attackId, 'riposte');
  assert.equal(e.hp, e.maxHp);
  assert.ok(run(w, 1.3).some(v => v.type === 'hit' && v.id === p.id));
  assert.ok(p.hp < before);
  const rear = fixture('balderRapier', 'parryStance');
  run(rear.w, rear.e.data.parryOpen + 0.18);
  rear.p.z = -1;
  rear.p.angle = 0;
  rear.w.hit(rear.p, rear.e, {
    ar: 120,
    poise: 20,
    staminaDamage: 50
  });
  assert.ok(rear.e.hp < rear.e.maxHp);
  assert.notEqual(rear.p.state, 'parried');
});
test('bolts and greatarrows travel, miss side steps, and never resolve as instant melee', () => {
  for (const [type, id] of [['balderCrossbow','shot'], ['silverGreatbow','greatShot']]) {
    const {w, e, p} = fixture(type, id);
    run(w, e.data.windup + 0.15);
    assert.equal(p.hp, p.maxHp);
    assert.equal(w.projectiles.length, 1);
    p.x = 2;
    run(w, 2);
    assert.equal(p.hp, p.maxHp);
    assert.equal(w.projectiles.length, 0);
    const close = fixture(type, id);
    close.p.z = 1.2;
    close.p.x = 2;
    run(close.w, 3);
    assert.equal(close.p.hp, close.p.maxHp);
  }
  const {w, e, p} = fixture('silverGreatbow', 'greatShot');
  const z = p.z;
  run(w, e.duration + 1, { guard: true });
  assert.equal(p.hp, p.maxHp);
  assert.ok(p.z > z + 0.7, 'a blocked greatarrow still pushes back');
});
test('archers switch their visible loadout through a timed state and then use melee AI', () => {
  for (const type of ['balderCrossbow', 'silverGreatbow']) {
    const {w, e, p} = fixture(type);
    w.aiFrozen = false;
    p.z = 2.5;
    run(w, 0.2);
    assert.equal(e.data.attackId, 'switchMelee');
    assert.equal(e.ranged, true);
    run(w, 0.6);
    assert.equal(e.ranged, false);
    assert.equal(!!e.hasShield, type === 'silverGreatbow');
    run(w, 1.4);
    assert.ok(['attack', 'idle', 'guard'].includes(e.state));
    assert.notEqual(e.data.projectile, 'greatArrow');
  }
});
test('preview freezes all combat, and each combo has isolated per-actor contact sets', () => {
  const {w, e, p} = fixture('silverSword', 'tripleSlash');
  w.enemyDrill = { mode: 'preview' };
  const before = [
    p.hp,
    p.z,
    e.time,
    e.z
  ];
  run(w, 5, { guard: true });
  assert.deepEqual([
    p.hp,
    p.z,
    e.time,
    e.z
  ], before);
  const a = fixture('silverSword', 'tripleSlash');
  const b = fixture('silverSword', 'tripleSlash');
  a.e.data.windows[0].hit.add(100);
  assert.equal(b.e.data.windows[0].hit.size, 0);
  assert.equal(a.e.data.windows[1].hit.size, 0);
});
test('all shields remain upright in their grip, and the greatbow spans a different silhouette', () => {
  for (const type of ['balderSword', 'balderRapier', 'heavyMace', 'silverSword', 'silverSpear']) {
    const {e} = fixture(type);
    e.guard = true;
    e.state = 'guard';
    const rig = new Rig(e);
    rig.update(0, 0);
    rig.root.updateMatrixWorld(true);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(rig.shield.getWorldQuaternion(new THREE.Quaternion()));
    assert.ok(up.y > 0.9, type);
    rig.dispose();
  }
  const {e} = fixture('silverGreatbow');
  const rig = new Rig(e);
  rig.update(0, 0);
  assert.equal(rig.knightRanged.visible, true);
  assert.equal(rig.knightMelee.visible, false);
  assert.equal(rig.weapon.parent, rig.lHand);
  rig.dispose();
});
test('heavy knights can be riposted after parry with normal and running input', () => {
  for (const kind of ['light', 'running']) {
    const {w, e, p} = fixture('heavyMace', 'swing');
    w.comboState.enabled = false;
    w.setState(e, 'parried', 2.6, { parriedBy: p.id });
    w.setState(p, 'idle');
    p.z = 8;
    assert.equal(w.startAttack(p, kind), true);
    assert.equal(p.state, 'critical');
    assert.equal(p.data.kind, 'riposte');
    assert.equal(p.data.target, e);
    assert.equal(e.state, 'victim');
  }
});
