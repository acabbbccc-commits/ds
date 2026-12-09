import assert from 'node:assert/strict';
import { test } from 'node:test';
import { installPatch8 } from '../patch8.js';
import { CombatWorld, WAVE_COUNTS } from '../src/combat/world.js';
import { Progression } from '../src/core/progression.js';

function hit(world, attacker, target, ar) {
  assert.equal(world.hit(attacker, target, { ar, poise: 0, bleed: 0, kind: 'light' }), true);
}

test('a lethal hit retains its calculated damage and caps effective damage at the remaining HP', () => {
  const world = new CombatWorld();
  const [enemy] = world.enemies;
  enemy.hp = 7;

  hit(world, world.player, enemy, 40);

  const { dealt, effectiveDealt, received, effectiveReceived, rows } = world.battleDamage.snapshot();
  assert.deepEqual({ dealt, effectiveDealt, received, effectiveReceived }, {
    dealt: 40, effectiveDealt: 7, received: 0, effectiveReceived: 0
  });
  assert.equal(rows.length, 1);
  assert.ok(rows[0].label);
  assert.equal(rows[0].hits, 1);
  assert.equal(rows[0].damage, 40);
  assert.equal(rows[0].effective, 7);
});

test('each clear stores only that wave and keeps earlier reports stable through the final wave', () => {
  const world = new CombatWorld({ mode: 'wave', waveDifficulty: 'normal', waveStage: 1 });
  world.aiFrozen = true;
  let firstReport;
  let expectedDealt = 0;
  let expectedEffective = 0;

  for (let wave = 1; wave <= WAVE_COUNTS.length; wave++) {
    assert.equal(world.wave, wave);
    const enemies = world.live();
    for (const enemy of enemies) {
      enemy.hp = wave;
      hit(world, world.player, enemy, wave * 10);
    }
    world.hitstop = 0;
    world.step(1 / 120);

    const [clear, ...duplicateClears] = world.drainEvents().filter(event => event.type === 'waveCleared');
    assert.ok(clear, `missing clear report for wave ${wave}`);
    assert.equal(duplicateClears.length, 0);
    assert.equal(clear.wave, wave);
    assert.equal(clear.difficulty, 'normal');
    assert.equal(clear.stage, 1);
    assert.equal(clear.report.dealt, wave * 10 * enemies.length);
    assert.equal(clear.report.effectiveDealt, wave * enemies.length);
    assert.equal(clear.report.rows.reduce((hits, row) => hits + row.hits, 0), enemies.length);
    if (wave === 1) firstReport = clear.report;
    expectedDealt += clear.report.dealt;
    expectedEffective += clear.report.effectiveDealt;
  }

  assert.equal(world.outcome, 'victory');
  assert.equal(firstReport.dealt, 10);
  assert.equal(firstReport.effectiveDealt, 1);
  assert.equal(firstReport.rows[0].hits, 1);
  assert.equal(world.battleDamage.snapshot().dealt, expectedDealt);
  assert.equal(world.battleDamage.snapshot().effectiveDealt, expectedEffective);
});

test('defeat retains both damage totals through recovery and clears them on retry', () => {
  const world = new CombatWorld({ mode: 'wave', waveStage: 1 });
  const [enemy] = world.enemies;
  world.player.hp = 8;
  hit(world, world.player, enemy, 5);
  hit(world, enemy, world.player, 95);

  assert.equal(world.outcome, 'defeat');
  assert.ok(world.drainEvents().some(event => event.type === 'defeat'));
  world.restoreAfterBattle();
  const { dealt, effectiveDealt, received, effectiveReceived } = world.battleDamage.snapshot();
  assert.deepEqual({ dealt, effectiveDealt, received, effectiveReceived }, {
    dealt: 5, effectiveDealt: 5, received: 10, effectiveReceived: 8
  });

  world.reset();
  assert.deepEqual(world.battleDamage.snapshot(), {
    dealt: 0, effectiveDealt: 0, received: 0, effectiveReceived: 0, rows: []
  });
});

test('a lethal boosted combo finisher attributes its bonus to the part without double counting', () => {
  const progression = new Progression();
  progression.data.comboParts = {
    items: [{ id: 1, effectId: 'fire_charge', rhythmId: 'single' }], slots: [1]
  };
  const world = new CombatWorld({ weapon: 'sword', encounter: 'hollow', progression,
    combo: { continuousCombos: false } });
  const patch = installPatch8({ world, progression });
  world.aiFrozen = true;
  const [enemy] = world.enemies;
  Object.assign(enemy, { x: 0, z: 2, angle: Math.PI, hp: 52, maxHp: 52 });

  const dt = 1 / 120;
  const step = (pressed = {}) => world.step(dt, { move: { x: 0, y: 0 }, held: {}, released: {}, pressed });
  world.setState(enemy, 'parried', 2.5, { parriedBy: world.player.id });
  const session = world.comboState.session;
  for (const note of session.chart.notes.filter(note => note.stage === 0)) {
    for (let tick = 0; session.elapsed < note.time + 0.03; tick++) {
      assert.ok(tick < 2000, 'combo input should become available');
      step();
    }
    step({ [note.button]: true });
  }
  for (let tick = 0; world.comboState.session === session; tick++) {
    assert.ok(tick < 2000, 'combo should finish');
    step();
  }

  const hits = world.drainEvents().filter(event => event.type === 'hit' && event.id === enemy.id);
  assert.equal(hits.length, 2);
  const report = world.battleDamage.snapshot();
  assert.equal(world.outcome, 'victory');
  assert.equal(report.dealt, hits[0].damage + hits[1].damage);
  assert.equal(report.effectiveDealt, enemy.maxHp);
  assert.deepEqual(report.rows.find(row => row.label === 'コンボパーツ・火纏い'), {
    label: 'コンボパーツ・火纏い', hits: 1, damage: 13, effective: 2
  });
  assert.equal(patch.damageByEffect.fire_charge, 2);
});
