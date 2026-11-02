import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Progression } from '../src/core/progression.js';
import {
  weaponAttack,
  weaponPoise,
  weaponUpgradeCost
} from '../src/data/weapon-upgrades.js';
import { CombatWorld } from '../src/combat/world.js';
test('weapon upgrades double in cost, are independent, persist, and reject insufficient funds', () => {
  const values = new Map();
  const storage = {
    getItem: k => values.get(k),
    setItem: (k, v) => values.set(k, v)
  };
  const p = new Progression(storage);
  assert.deepEqual([1, 2, 3, 4].map(weaponUpgradeCost), [200, 400, 800, 1600]);
  assert.equal(p.upgradeWeapon('sword'), false);
  p.earn(600);
  assert.equal(p.upgradeWeapon('sword'), true);
  assert.equal(p.data.souls, 400);
  assert.equal(p.upgradeWeapon('sword'), true);
  assert.equal(p.data.souls, 0);
  assert.equal(p.data.weaponLevels.sword, 3);
  assert.equal(p.data.weaponLevels.axe, 1);
  assert.equal(p.upgradeWeapon('sword'), false);
  assert.equal(p.upgradeWeapon('unknown'), false);
  assert.deepEqual(new Progression(storage).data, p.data);
});
test('old saves start every weapon at level one; upgraded attacks use the separate AR formula', () => {
  const old = new Progression({
    getItem: () => JSON.stringify({
      version: 1,
      souls: 800
    }),
    setItem() {
    }
  });
  assert.ok(Object.values(old.data.weaponLevels).every(v => v === 1));
  old.upgradeWeapon('sword');
  const w = new CombatWorld({ progression: old });
  w.aiFrozen = true;
  w.startAttack(w.player);
  assert.ok(Math.abs(w.player.data.ar - weaponAttack('sword', 2)) < 1e-9);
  assert.equal(w.player.data.poise, weaponPoise('sword', 2));
  assert.equal(w.player.data.poise, 22);
  assert.equal(w.weaponAR(w.enemies[0]), 95);
  w.player.weapon = 'axe';
  assert.equal(w.weaponAR(w.player), 110);
  w.reset();
  assert.equal(w.player.weaponLevels.sword, 2);
});
