import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CombatWorld } from '../src/combat/world.js';
import { ARMOR_SETS } from '../src/data/equipment.js';
const next = {
  pressed: { armorNext: true },
  held: {}
};
const empty = {
  pressed: {},
  held: {}
};
test('armor cycles through every set and updates stats while preserving health ratio', () => {
  const w = new CombatWorld();
  const p = w.player;
  p.hp = 60;
  p.stamina = 42;
  for (const id of [
      ...Object.keys(ARMOR_SETS).slice(1),
      'knight'
    ]) {
    w.controls(next, 0, 0);
    assert.equal(p.armorSet, id);
    assert.equal(Object.hasOwn(p, 'defense'), false);
    assert.equal(p.load, ARMOR_SETS[id].load);
    assert.equal(p.hp / p.maxHp, 0.5);
    assert.equal(p.stamina, 42);
  }
});
test('armor waits for an action and reset clears queued changes', () => {
  const w = new CombatWorld();
  w.startAttack(w.player, 'light');
  w.controls(next, 0, 0);
  assert.equal(w.player.armorSet, 'knight');
  w.setState(w.player, 'idle');
  w.controls(empty, 0, 0);
  assert.equal(w.player.armorSet, 'havel');
  w.startAttack(w.player, 'light');
  w.controls(next, 0, 0);
  w.reset();
  w.controls(empty, 0, 0);
  assert.equal(w.player.armorSet, 'knight');
  w.player.hp = 0;
  w.controls(next, 0, 0);
  assert.equal(w.pendingArmorSwitches, 0);
});
