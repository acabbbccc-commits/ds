import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CombatWorld } from '../src/combat/world.js';
import { installTest1Patch } from '../test1-patch.js';
function setup(stage = 1) {
  const target = new EventTarget();
  const context = { mode: 'play', world: new CombatWorld({ mode: 'wave', waveStage: stage }) };
  context.world.aiFrozen = true;
  let time = 0;
  const patch = installTest1Patch(context, target, () => time);
  const key = (code = 'KeyQ', repeat = false, delay = 100) => {
    time += delay;
    const event = new Event('keydown', { cancelable: true });
    Object.assign(event, { code, repeat });
    target.dispatchEvent(event);
  };
  return { context, target, patch, key };
}
test('three Q taps skip one spawn, with final black knights and archer awarding victory', () => {
  for (const stage of [1, 3, 4, 5]) {
    const { context, key } = setup(stage);
    const world = context.world;
    for (let wave = 1; wave <= 7; wave++) {
      const enemies = [...world.live()];
      key();
      key();
      assert.deepEqual(world.live(), enemies);
      key();
      assert.equal(world.live().length, 0);
      assert.ok(enemies.every(enemy => enemy.hp === 0 && enemy.state === 'dead'));
      assert.equal(world.finished, wave === 7);
      world.step(1 / 120);
      assert.equal(world.wave, Math.min(wave + 1, 7));
    }
    assert.equal(world.outcome, 'victory');
    assert.equal(world.drainEvents().filter(event => event.type === 'victory').length, 1);
  }
});
test('holding Q, interrupted or slow taps, pause, blur and uninstall cannot trigger a skip', () => {
  const { context, target, patch, key } = setup();
  const world = context.world;
  key(); key('KeyQ', true); key('KeyQ', true);
  assert.equal(world.kills, 0);
  key('KeyW'); key(); key();
  assert.equal(world.kills, 0);
  key('KeyQ', false, 1100);
  assert.equal(world.kills, 0);
  context.mode = 'pause'; key();
  context.mode = 'play'; key(); key();
  assert.equal(world.kills, 0);
  target.dispatchEvent(new Event('blur')); key(); key();
  assert.equal(world.kills, 0);
  patch.uninstall(); key(); key(); key();
  assert.equal(world.kills, 0);
});
test('retry discards partial taps and non-wave battles are unaffected', () => {
  const { context, key } = setup();
  key(); key(); context.world.reset(); key();
  assert.equal(context.world.kills, 0);
  context.world.reset({ encounter: 'group' });
  key(); key(); key();
  assert.equal(context.world.kills, 0);
});
