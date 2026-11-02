import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS } from '../src/data/weapons.js';
import { auditEquipmentStates } from '../scripts/equipment-state-audit.mjs';
test('all weapon, shield and armor combinations survive ordinary combat states and save restoration', () => {
  const rows = Object.keys(WEAPONS).flatMap(auditEquipmentStates);
  assert.equal(rows.length, 672);
  const failures = rows.filter(r => !r.ok).map(r => ({
    weaponId: r.weaponId,
    shieldId: r.shieldId,
    armorId: r.armorId,
    states: r.states.filter(s => !s.ok),
    boundaries: r.parryBoundaryTrials.filter(s => !s.ok),
    persistence: r.persistence
  }));
  assert.deepEqual(failures, []);
});
