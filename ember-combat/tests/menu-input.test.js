import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  menuDirection,
  moveMenuFocus,
  keyboardMenuInput
} from '../src/ui/menu-input.js';
test('menu stick accepts partial tilt, chooses one diagonal direction and rejects drift', () => {
  for (const mapping of ['standard', '']) {
    assert.deepEqual(menuDirection({
      mapping,
      axes: [0, 0.5]
    }), {
      x: 0,
      y: 1
    });
    assert.deepEqual(menuDirection({
      mapping,
      axes: [0, -0.5]
    }), {
      x: 0,
      y: -1
    });
    assert.deepEqual(menuDirection({
      mapping,
      axes: [0.5, 0.5]
    }), {
      x: 0,
      y: 1
    });
    assert.deepEqual(menuDirection({
      mapping,
      axes: [-0.6, 0.4]
    }), {
      x: -1,
      y: 0
    });
    assert.deepEqual(menuDirection({
      mapping,
      axes: [0.15, -0.12]
    }), {
      x: 0,
      y: 0
    });
  }
  assert.deepEqual(menuDirection({ axes: [0, 1] }, { up: true }), {
    x: 0,
    y: -1
  });
});
test('menu navigation moves focus in both directions, wraps, and restores missing focus', () => {
  let selected = -1;
  const controls = [0, 1, 2].map(i => ({
    focus() {
      selected = i;
    }
  }));
  moveMenuFocus(controls, controls[0], 1);
  assert.equal(selected, 1);
  moveMenuFocus(controls, controls[0], -1);
  assert.equal(selected, 2);
  moveMenuFocus(controls, controls[2], 1);
  assert.equal(selected, 0);
  moveMenuFocus(controls, null, 1);
  assert.equal(selected, 0);
});

function menuKey(code, extra = {}) {
  return {
    code,
    preventDefault() {
      this.prevented = true;
    },
    stopImmediatePropagation() {
      this.stopped = true;
    },
    ...extra
  };
}
test('keyboard menu arrows and Tab move focus, Enter activates once, Escape returns', () => {
  let focus = -1;
  let clicks = 0;
  let backs = 0;
  const controls = [0, 1, 2].map(i => ({
    focus() {
      focus = i;
    },
    click() {
      clicks++;
    }
  }));
  for (const [code, extra, expected] of [
      [
        'ArrowDown',
        {},
        1
      ],
      [
        'ArrowUp',
        {},
        2
      ],
      [
        'Tab',
        {},
        1
      ],
      [
        'Tab',
        { shiftKey: true },
        2
      ]
    ]) {
    const event = menuKey(code, extra);
    keyboardMenuInput(event, controls, controls[0], () => backs++);
    assert.equal(focus, expected);
    assert.ok(event.prevented && event.stopped);
  }
  keyboardMenuInput(menuKey('Enter'), controls, controls[0], () => backs++);
  keyboardMenuInput(menuKey('Enter', { repeat: true }), controls, controls[0], () => backs++);
  assert.equal(clicks, 1);
  keyboardMenuInput(menuKey('Escape'), controls, controls[0], () => backs++);
  assert.equal(backs, 1);
  assert.equal(keyboardMenuInput(menuKey('KeyJ'), controls, controls[0], () => backs++), false);
});
test('keyboard settings change with left/right and Enter advances from select', () => {
  let changes = 0;
  let focused = false;
  const select = {
    tagName: 'SELECT',
    options: [0, 1, 2],
    selectedIndex: 0,
    dispatchEvent() {
      changes++;
    }
  };
  const button = {
    focus() {
      focused = true;
    }
  };
  keyboardMenuInput(menuKey('ArrowLeft'), [select, button], select, () => {
  });
  assert.equal(select.selectedIndex, 2);
  keyboardMenuInput(menuKey('ArrowRight'), [select, button], select, () => {
  });
  assert.equal(select.selectedIndex, 0);
  assert.equal(changes, 2);
  keyboardMenuInput(menuKey('Enter'), [select, button], select, () => {
  });
  assert.equal(focused, true);
});
