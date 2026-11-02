import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  equipmentCases,
  assertCoverage
} from '../scripts/equipment-cases.mjs';
import {
  auditOrange,
  auditBoundaries
} from '../scripts/equipment-audit.mjs';
import { WEAPONS } from '../src/data/weapons.js';
test('coverage refuses missing, failed and zero-trial rows', () => {
  const expected = equipmentCases();
  assert.throws(() => assertCoverage(expected, []));
  assert.throws(() => assertCoverage(expected, expected.map(c => ({
    ...c,
    ok: true,
    trials: 0
  }))));
});
for (const weaponId of Object.keys(WEAPONS)) {
  test(`${ weaponId }: every shared move/hand/stage, either attacker, exact boundaries and all orange ticks`, t => {
    const cases = equipmentCases().filter(c => c.weaponId === weaponId);
    const orange = cases.map(c => auditOrange(c));
    const bounds = cases.map(c => auditBoundaries(c));
    assert.deepEqual(orange.filter(r => !r.ok).map(({key, rows}) => ({
      key,
      failures: rows.filter(r => !r.ok)
    })), []);
    assertCoverage(cases, orange);
    assertCoverage(cases, bounds);
    t.diagnostic(`${ cases.length } stage/hand/actor cases, ${ orange.reduce((n, r) => n + r.rows.length, 0) } input ticks, ${ bounds.reduce((n, r) => n + r.trials, 0) } exact boundary trials`);
  });
}
test('locked attacks forecast every shared stage against the separated receiver position', () => {
  const cases = equipmentCases();
  const rows = cases.map(c => auditOrange(c, { lock: true }));
  assert.deepEqual(rows.filter(r => !r.ok).map(r => r.key), []);
  assertCoverage(cases, rows);
});
