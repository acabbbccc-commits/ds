import { test } from 'node:test';
import assert from 'node:assert/strict';
import { staminaRecoveryRate } from '../src/combat/stamina.js';
import { CombatWorld } from '../src/combat/world.js';
for (const [load, expected] of [[50,45], [50.01,36], [100,36], [100.01,31.5]]) {
  test(`stamina recovery applies load boundaries at ${ load }%`, () => {
    assert.ok(Math.abs(staminaRecoveryRate({ load }) - expected) < 1e-9);
  });
}
test('equipment, ring, poison and guard modifiers combine in the real combat update', () => {
  const world = new CombatWorld();
  Object.assign(world.player, {
    stamina: 50,
    maxStamina: 200,
    load: 60,
    guard: true,
    staminaRegen: 5,
    ring: 'chloranthy',
    poison: 5
  });
  assert.ok(Math.abs(staminaRecoveryRate(world.player) - 8.8) < 1e-9);
  world.updateActor(world.player, 0.5);
  assert.ok(Math.abs(world.player.stamina - 54.4) < 1e-9);
});
