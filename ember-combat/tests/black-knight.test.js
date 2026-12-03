import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CombatWorld } from '../src/combat/world.js';
import { BLACK_KNIGHT_ATTACKS } from '../src/data/black-knight.js';
import { incomingParryCue } from '../src/combat/parry-timing.js';
import { Rig } from '../src/render/rig.js';
import { NpcTeamBattle, REINFORCEMENT_TIME } from '../npc_team_battle/battle.js';
import { installPatch11 } from '../patch11/patch11.js';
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

function fixture(id) {
  const w = new CombatWorld({ mode: 'blackKnight' });
  const p = w.player;
  const e = w.enemies[0];
  w.aiFrozen = true;
  p.x = 0;
  p.z = id === 'running' ? 5.3 : 0.85;
  p.angle = Math.PI;
  p.hp = p.maxHp = 10000;
  p.maxStamina = p.stamina = 1000;
  p.regenDelay = 20;
  e.x = 0;
  e.z = 0;
  e.angle = 0;
  w.startBlackKnightAttack(e, id);
  w.drainEvents();
  return {
    w,
    p,
    e
  };
}

function run(w, seconds, held = {}) {
  for (let t = 0; t < seconds; t += STEP) {
    w.step(STEP, {
      ...empty,
      held
    });
  }
  return w.drainEvents();
}
test('black knight starts at 750 HP and awards 800 souls once', () => {
  const w = new CombatWorld({ mode: 'blackKnight' });
  const e = w.enemies[0];
  assert.equal(w.enemies.length, 1);
  assert.equal(e.hp, 750);
  w.hit(w.player, e, {
    ar: 50000,
    poise: 100,
    staminaDamage: 100
  });
  assert.equal(e.state, 'dead');
  assert.equal(w.souls, 800);
  assert.equal(w.finished, true);
  w.kill(e);
  assert.equal(w.souls, 800);
  w.reset();
  assert.equal(w.souls, 0);
  assert.equal(w.enemies[0].hp, 750);
});

test('patch11 grants black knights 1125 HP in duels, waves and team reinforcements', () => {
  const world = new CombatWorld();
  const patch = installPatch11({ world, scene: {}, hud: {} });
  const assertBoostedHealth = enemy => {
    assert.equal(enemy.hp, 1125);
    assert.equal(enemy.maxHp, 1125);
  };

  world.reset({ mode: 'blackKnight' });
  assertBoostedHealth(world.enemies[0]);
  world.enemies[0].hp -= 100;
  world.reset();
  assertBoostedHealth(world.enemies[0]);

  world.reset({ mode: 'wave', waveStage: 5 });
  world.wave = world.waveCounts.length - 1;
  world.spawnWave();
  const waveKnights = world.enemies.filter(enemy => enemy.type === 'blackKnight');
  assert.equal(waveKnights.length, 3);
  waveKnights.forEach(assertBoostedHealth);

  world.reset({});
  const battle = new NpcTeamBattle(world);
  world.clock = REINFORCEMENT_TIME;
  battle.update();
  assertBoostedHealth(battle.combatants.find(enemy => enemy.type === 'blackKnight'));

  patch.uninstall();
  world.reset({ mode: 'blackKnight' });
  assert.equal(world.enemies[0].hp, 750);
  assert.equal(world.enemies[0].maxHp, 750);
});

for (const [id, move] of Object.entries(BLACK_KNIGHT_ATTACKS)) {
  test(`${ id }: real simulation hits once per contact with the specified physical damage`, () => {
    const {w, p, e} = fixture(id);
    const events = run(w, e.duration + 0.4).filter(v => v.type === 'hit' && v.id === p.id);
    assert.equal(events.length, id === 'combo' ? 4 : 1);
    assert.ok(events.every(v => v.damage === ({ combo: 54, pound: 57, golf: 57, stab: 54, charged: 54, running: 54, bash: 31 })[id]), JSON.stringify(events));
    assert.equal(e.state, 'idle');
  });
  test(`${ id }: frontal guard blocks HP damage and spends stamina`, () => {
    const {w, p, e} = fixture(id);
    const events = run(w, e.duration + 0.1, { guard: true });
    assert.equal(p.hp, p.maxHp);
    assert.ok(p.stamina < 1000);
    assert.equal(events.filter(v => v.type === 'block').length, id === 'combo' ? 4 : 1);
  });
  test(`${ id }: orange parry cue results in an actual parry and cancels remaining hits`, () => {
    const {w, p, e} = fixture(id);
    let cue;
    for (let i = 0; i < 1000; i++) {
      cue = incomingParryCue(w);
      if (cue?.phase === 'ready') {
        break;
      }
      w.step(STEP, empty);
    }
    assert.equal(cue?.phase, 'ready');
    w.step(STEP, {
      ...empty,
      pressed: { parry: true }
    });
    const events = run(w, 1);
    assert.ok(events.some(v => v.type === 'parry'), `${ id }: ${ JSON.stringify(events) }`);
    assert.equal(e.state, 'parried');
    assert.equal(p.hp, p.maxHp);
  });
}
test('combo later contacts get independent parry cues after the first has been blocked', () => {
  const {w, p} = fixture('combo');
  run(w, 1.4, { guard: true });
  assert.equal(p.hp, p.maxHp);
  let cue;
  for (let i = 0; i < 150; i++) {
    cue = incomingParryCue(w);
    if (cue?.phase === 'ready') {
      break;
    }
    w.step(STEP, {
      ...empty,
      held: { guard: true }
    });
  }
  assert.equal(cue?.phase, 'ready');
  w.step(STEP, {
    ...empty,
    pressed: { parry: true }
  });
  assert.ok(run(w, 0.8).some(e => e.type === 'parry'));
});
test('a parry on the final combo contact retains the complete riposte opening', () => {
  const {w, p, e} = fixture('combo');
  run(w, 3.8, { guard: true });
  let cue;
  for (let i = 0; i < 120; i++) {
    cue = incomingParryCue(w);
    if (cue?.phase === 'ready') {
      break;
    }
    w.step(STEP, {
      ...empty,
      held: { guard: true }
    });
  }
  assert.equal(cue?.phase, 'ready');
  w.step(STEP, {
    ...empty,
    pressed: { parry: true }
  });
  assert.ok(run(w, 0.7).some(v => v.type === 'parry'));
  assert.equal(e.state, 'parried');
  assert.ok(e.time < 1);
  assert.equal(p.hp, p.maxHp);
});
test('shield bash misses outside its short reach, and golf launches only unguarded targets', () => {
  const {w, p, e} = fixture('bash');
  p.z = 3;
  assert.ok(!run(w, e.duration + 0.1).some(e => e.type === 'hit' || e.type === 'block'));
  const golf = fixture('golf');
  let launched = false;
  for (let t = 0; t < 2; t += STEP) {
    golf.w.step(STEP, empty);
    if (golf.p.y > 0.15) {
      launched = true;
    }
  }
  assert.ok(launched);
  const guarded = fixture('golf');
  run(guarded.w, 2, { guard: true });
  assert.equal(guarded.p.y, 0);
});
test('running charge closes real distance, while charged stab has a longer planted windup', () => {
  const running = fixture('running');
  run(running.w, 0.8);
  assert.ok(running.e.z > 1);
  const charged = fixture('charged');
  run(charged.w, 0.8);
  assert.equal(charged.e.z, 0);
});
test('preview does not resolve damage, AI, or player input', () => {
  const {w, p, e} = fixture('running');
  w.knightDrill = { mode: 'preview' };
  const before = [
    p.hp,
    p.z,
    e.time,
    e.z
  ];
  run(w, 4, { guard: true });
  assert.deepEqual([
    p.hp,
    p.z,
    e.time,
    e.z
  ], before);
});
test('all attack rigs remain finite, the golf blade rises, and the bash extends the shield', () => {
  for (const id of Object.keys(BLACK_KNIGHT_ATTACKS)) {
    const {e} = fixture(id);
    const rig = new Rig(e);
    let low;
    let high;
    for (let t = 0; t <= e.duration; t += 1 / 30) {
      e.time = t;
      rig.update(1 / 30, t);
      rig.root.updateMatrixWorld(true);
      rig.root.traverse(o => {
        assert.ok(o.matrixWorld.elements.every(Number.isFinite), `${ id }: ${ o.name }`);
      });
      if (id === 'pound' || id === 'golf') {
        const tip = rig.weapon.localToWorld(new THREE.Vector3(0, 0, 2.16));
        assert.ok(tip.y >= 0.02, `${ id }: blade tip must not pass below the floor (${ tip.y })`);
      }
      if (id === 'golf' && Math.abs(t - e.data.windup) < 1 / 30) {
        low = new THREE.Vector3(0, 0, 1).applyQuaternion(rig.weapon.getWorldQuaternion(new THREE.Quaternion())).y;
      }
      if (id === 'golf' && Math.abs(t - e.data.windup - e.data.active) < 1 / 30) {
        high = new THREE.Vector3(0, 0, 1).applyQuaternion(rig.weapon.getWorldQuaternion(new THREE.Quaternion())).y;
      }
    }
    if (id === 'golf') {
      assert.ok(high > low + 1, `${ low } -> ${ high }`);
    }
    if (id === 'bash') {
      e.time = 0.1;
      rig.update(0, 0);
      const before = rig.shield.getWorldPosition(new THREE.Vector3());
      e.time = e.data.windup + e.data.active * 0.65;
      rig.update(0, 0);
      const after = rig.shield.getWorldPosition(new THREE.Vector3());
      assert.ok(after.z > before.z + 0.1, 'shield face must move toward the target');
    }
  }
});
