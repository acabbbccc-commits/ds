import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browserBoot } from '../boss.js';

test('standalone boot yields when the game takes ownership during startup', async () => {
  const host = {};
  const boot = browserBoot(host);
  host.__emberBossHostLoading = true;
  await boot;
  assert.equal(host.__ember, undefined);
});

test('standalone boot does not reinstall an already running boss', async () => {
  await browserBoot({ __emberBoss: {}, __ember: {} });
});
