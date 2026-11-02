import { test } from 'node:test';
import assert from 'node:assert/strict';
import { confirmTitle } from '../src/ui/title-input.js';
test('title A activates the selected button and falls back to start without focus', () => {
  let starts = 0;
  let clicks = 0;
  const controls = Array.from({ length: 6 }, () => ({
    click() {
      clicks++;
    }
  }));
  for (const focus of controls) {
    confirmTitle('gamepad', focus, controls, () => starts++);
  }
  assert.equal(clicks, 6);
  assert.equal(starts, 0);
  confirmTitle('gamepad', null, controls, () => starts++);
  assert.equal(starts, 1);
});
test('title Enter retains keyboard activation of the focused control', () => {
  let starts = 0;
  let clicks = 0;
  const control = {
    click() {
      clicks++;
    }
  };
  confirmTitle('keyboard', control, [control], () => starts++);
  assert.equal(clicks, 1);
  assert.equal(starts, 0);
  confirmTitle('keyboard', null, [control], () => starts++);
  assert.equal(starts, 1);
});
