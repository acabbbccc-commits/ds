import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FixedStepSimulation,
  SIMULATION_STEP_SECONDS
} from '../src/core/simulation.js';
import { CombatWorld } from '../src/combat/world.js';
const inputFrame = (pressed = {}, released = {}) => ({
  move: {
    x: 0,
    y: 0
  },
  held: {},
  pressed,
  released
});
test('sub-tick render frames retain press and release edges until a simulation tick', () => {
  const simulation = new FixedStepSimulation();
  const received = [];
  const consume = (deltaTime, frame) => received.push({
    deltaTime,
    frame
  });
  simulation.advance(SIMULATION_STEP_SECONDS / 4, inputFrame({ light: true }), 1, consume);
  simulation.advance(SIMULATION_STEP_SECONDS / 4, inputFrame({}, { light: true }), 1, consume);
  assert.equal(received.length, 0);
  simulation.advance(SIMULATION_STEP_SECONDS / 2, inputFrame(), 1, consume);
  assert.equal(received.length, 1);
  assert.equal(received[0].deltaTime, SIMULATION_STEP_SECONDS);
  assert.deepEqual(received[0].frame.pressed, { light: true });
  assert.deepEqual(received[0].frame.released, { light: true });
});
test('attack press counts accumulate across render frames and clear after consumption', () => {
  const simulation = new FixedStepSimulation();
  const counts = [];
  const consume = (_deltaTime, frame) => counts.push(frame.attackPressCounts);
  const press = { ...inputFrame({ light: true }), attackPressCounts: { light: 2 } };
  simulation.advance(SIMULATION_STEP_SECONDS / 2, press, 1, consume);
  assert.deepEqual(counts, []);
  simulation.advance(SIMULATION_STEP_SECONDS / 2, inputFrame({ light: true }), 1, consume);
  simulation.advance(SIMULATION_STEP_SECONDS, inputFrame(), 1, consume);
  assert.deepEqual(counts, [{ light: 3 }, {}]);
});
test('a rejected step retries edges and successful substeps consume them exactly once', () => {
  const simulation = new FixedStepSimulation();
  const frames = [];
  simulation.advance(SIMULATION_STEP_SECONDS * 4, inputFrame({ parry: true }), 1, (_deltaTime, frame) => {
    frames.push(frame);
    return frames.length > 1;
  });
  assert.equal(frames.length, 4);
  assert.deepEqual(frames.map(frame => !!frame.pressed.parry), [true, true, false, false]);
});
test('hitstop retains a real queued parry until CombatWorld accepts input', () => {
  const simulation = new FixedStepSimulation();
  const world = new CombatWorld();
  world.aiFrozen = true;
  world.hitstop = SIMULATION_STEP_SECONDS * 2;
  simulation.advance(SIMULATION_STEP_SECONDS * 4, inputFrame({ parry: true }), 1, (deltaTime, frame) => world.step(deltaTime, frame));
  assert.equal(world.player.state, 'parry');
  assert.equal(world.drainEvents().filter(event => event.type === 'parrySwing').length, 1);
});
test('render rates keep the same simulation clock and time scaling without a browser', () => {
  for (const renderRate of [30, 60, 144]) {
    const simulation = new FixedStepSimulation();
    let ticks = 0;
    for (let frame = 0; frame < renderRate; frame++) {
      simulation.advance(1 / renderRate, inputFrame(), 1, () => {
        ticks++;
      });
    }
    assert.ok(Math.abs(ticks * SIMULATION_STEP_SECONDS - 1) <= SIMULATION_STEP_SECONDS, `${ renderRate } fps`);
  }
  const simulation = new FixedStepSimulation();
  let ticks = 0;
  simulation.advance(SIMULATION_STEP_SECONDS, inputFrame(), 4, () => {
    ticks++;
  });
  assert.equal(ticks, 4);
});
test('long render stalls are capped and resets can preserve paused input or clear new-battle input', () => {
  const simulation = new FixedStepSimulation();
  let elapsed = 0;
  simulation.advance(10, inputFrame(), 1, deltaTime => {
    elapsed += deltaTime;
  });
  assert.ok(elapsed <= 0.5 + Number.EPSILON);
  assert.ok(elapsed > 0.48);
  simulation.advance(0, inputFrame({ dodge: true }), 1, () => assert.fail('no tick expected'));
  simulation.reset({ clearPendingInput: false });
  simulation.advance(SIMULATION_STEP_SECONDS, inputFrame(), 1, (_deltaTime, frame) => assert.equal(frame.pressed.dodge, true));
  simulation.advance(0, inputFrame({ light: true }), 1, () => {
  });
  simulation.reset();
  simulation.advance(SIMULATION_STEP_SECONDS, inputFrame(), 1, (_deltaTime, frame) => assert.deepEqual(frame.pressed, {}));
});
