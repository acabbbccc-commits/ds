import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ARMOR_ICONS,
  updateArmorIcon
} from '../src/ui/armor-icons.js';
import { ARMOR_SETS } from '../src/data/equipment.js';
import { Progression } from '../src/core/progression.js';
test('all six armor sets have distinct labeled HUD artwork', () => {
  assert.equal(Object.keys(ARMOR_ICONS).length, 6);
  assert.equal(new Set(Object.values(ARMOR_ICONS)).size, 6);
  const icon = {
    dataset: {},
    setAttribute(k, v) {
      this[k] = v;
    }
  };
  for (const [id, a] of Object.entries(ARMOR_SETS)) {
    updateArmorIcon(icon, id);
    assert.equal(icon.dataset.armor, id);
    assert.equal(icon['aria-label'], a.label);
    assert.equal(icon.innerHTML, ARMOR_ICONS[id]);
  }
});
test('Havel is granted to new and existing saves without spending souls', () => {
  for (const saved of [
      null,
      {
        version: 1,
        souls: 123,
        ownedArmor: ['knight'],
        armor: 'knight'
      }
    ]) {
    const p = new Progression({ getItem: () => JSON.stringify(saved) });
    assert.deepEqual(p.data.ownedArmor, ['knight', 'havel']);
    assert.equal(p.data.souls, saved?.souls || 0);
    assert.equal(p.data.armor, 'knight');
  }
});
