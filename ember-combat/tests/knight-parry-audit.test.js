import { test } from 'node:test';
import assert from 'node:assert/strict';
import { auditParries } from '../scripts/audit-knight-parries.mjs';
for (const free of [false, true]) {
  test(`all knight orange ticks, including later combo hits and lateral offsets (${ free ? 'free AI' : 'fixed AI' })`, t => {
    const r = auditParries({ free });
    assert.ok(r.tested > 6000);
    assert.deepEqual(r.failures, []);
    t.diagnostic(`${ r.tested } orange input ticks tested; ${ r.failures.length } failures`);
  });
}
