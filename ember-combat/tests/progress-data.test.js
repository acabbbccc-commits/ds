import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Progression,
  PROGRESS_KEY,
  emptyAllocation
} from '../src/core/progression.js';
import {
  createInitialProgress,
  applySavedProgress
} from '../src/core/progress-data.js';
import { quoteAttributeAllocation } from '../src/core/level-allocation.js';
test('save restoration validates each persisted field and disregards injected combat statistics', () => {
  const saved = {
    version: 1,
    souls: 500,
    attributes: {
      vitality: 2,
      endurance: 99,
      estus: -1
    },
    weaponLevels: {
      sword: 3,
      axe: 0,
      spear: 35
    },
    ownedArmor: ['knight', 'havel', 'havel', 'blackKnight', 'constructor'],
    armor: 'blackKnight',
    ring: 'favor',
    maxHp: 999999,
    maxStamina: 999999
  };
  const before = structuredClone(saved);
  const progress = createInitialProgress();
  applySavedProgress(progress, saved);
  assert.equal(progress.souls, 500);
  assert.deepEqual(progress.attributes, {
    vitality: 2,
    endurance: 0,
    estus: 0
  });
  assert.equal(progress.weaponLevels.sword, 3);
  assert.equal(progress.weaponLevels.axe, 1);
  assert.equal(progress.weaponLevels.spear, 1);
  assert.deepEqual(progress.ownedArmor, ['knight', 'havel', 'blackKnight']);
  assert.equal(progress.armor, 'blackKnight');
  assert.equal(progress.ring, 'favor');
  assert.equal(Object.hasOwn(progress, 'maxHp'), false);
  assert.deepEqual(saved, before);
});
test('unsupported save versions leave independently allocated defaults unchanged', () => {
  const first = createInitialProgress({ ring: 'wolf' });
  const second = createInitialProgress({ ring: 'constructor' });
  const before = structuredClone(first);
  applySavedProgress(first, {
    version: 2,
    souls: 9999,
    armor: 'havel'
  });
  assert.deepEqual(first, before);
  first.ownedArmor.push('balder');
  first.weaponLevels.sword = 10;
  assert.deepEqual(second.ownedArmor, ['knight', 'havel']);
  assert.equal(second.weaponLevels.sword, 1);
  assert.equal(second.ring, 'none');
});
test('allocation quotes reject invalid point types without mutating the plan or current attributes', () => {
  const current = {
    vitality: 1,
    endurance: 2,
    estus: 0
  };
  for (const invalidPoints of [
      -1,
      0.5,
      '1',
      1n,
      Infinity,
      NaN
    ]) {
    const plan = {
      ...emptyAllocation(),
      vitality: invalidPoints
    };
    assert.equal(quoteAttributeAllocation(current, 1000000, plan), null);
    assert.equal(plan.vitality, invalidPoints);
    assert.deepEqual(current, {
      vitality: 1,
      endurance: 2,
      estus: 0
    });
  }
  const plan = {
    vitality: 1,
    endurance: 0,
    estus: 1
  };
  const quote = quoteAttributeAllocation(current, 1000000, plan);
  assert.deepEqual(quote.attributes, {
    vitality: 2,
    endurance: 2,
    estus: 1
  });
  assert.deepEqual(plan, {
    vitality: 1,
    endurance: 0,
    estus: 1
  });
  assert.equal(quote.points, 2);
});
test('the public progression API restores saved upgrades and persists a later transaction using the same schema', () => {
  const saves = new Map([[
      PROGRESS_KEY,
      JSON.stringify({
        version: 1,
        souls: 1000,
        weaponLevels: { sword: 2 }
      })
    ]]);
  const storage = {
    getItem: key => saves.get(key),
    setItem: (key, value) => saves.set(key, value)
  };
  const progress = new Progression(storage);
  assert.equal(progress.upgradeWeapon('sword'), true);
  const saved = JSON.parse(saves.get(PROGRESS_KEY));
  assert.equal(saved.version, 1);
  assert.equal(saved.souls, 600);
  assert.equal(saved.weaponLevels.sword, 3);
  assert.deepEqual(new Progression(storage).data, progress.data);
});
