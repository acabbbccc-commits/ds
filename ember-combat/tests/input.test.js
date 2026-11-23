import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Input,
  readDpad
} from '../src/core/input.js';
import { CombatWorld } from '../src/combat/world.js';
import {
  WEAPONS,
  SHIELDS
} from '../src/data/combat.js';
const handlers = {};
globalThis.addEventListener = (name, fn) => {
  (handlers[name] ??= []).push(fn);
};
globalThis.document = {
  addEventListener() {
  },
  hidden: false
};
let pads = [];
Object.defineProperty(globalThis, 'navigator', {
  value: { getGamepads: () => pads },
  configurable: true
});
const input = new Input();

test('D-pad down triggers summoning once per press without switching equipment', () => {
  input.clear();
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  pads = [{ index: 0, connected: true, mapping: 'standard', id: 'test pad', buttons, axes: [0, 0, 0, 0] }];
  input.poll();
  buttons[13] = { pressed: true, value: 1 };
  const frame = input.poll();
  assert.equal(frame.pressed.summon, true);
  assert.equal(frame.pressed.armorNext, false);
  assert.equal(frame.pressed.shieldNext, false);
  assert.equal(frame.pressed.weaponNext, false);
  assert.equal(input.poll().pressed.summon, false);
  buttons[13] = { pressed: false, value: 0 };
  assert.equal(input.poll().released.summon, true);
  pads = [];
  input.clear();
});

test('menu transitions do not replay held controller input after clearing', () => {
  for (const mapping of ['standard', '']) {
    for (const [transition, button, action] of [
        [
          'pause home',
          mapping ? 0 : 1,
          'confirm'
        ],
        [
          'defeat home',
          mapping ? 0 : 1,
          'confirm'
        ],
        [
          'victory home',
          mapping ? 0 : 1,
          'confirm'
        ],
        [
          'result cancel',
          mapping ? 1 : 2,
          'dodge'
        ],
        ['pause and resume', 9, 'menu']
      ]) {
      pads = [];
      input.clear();
      input.poll();
      const pad = {
        index: 0,
        connected: true,
        mapping,
        id: mapping ? 'standard' : 'HORIPAD 4',
        buttons: Array.from({ length: 16 }, () => ({
          pressed: false,
          value: 0
        })),
        axes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 3.285714]
      };
      pads = [pad];
      input.poll();
      pad.buttons[button] = {
        pressed: true,
        value: 1
      };
      assert.equal(input.poll().pressed[action], true, transition);
      input.clear();
      input.clear();
      for (let frame = 0; frame < 6; frame++) {
        assert.equal(input.poll().pressed[action], false, transition);
      }
      pad.buttons[button] = {
        pressed: false,
        value: 0
      };
      input.poll();
      pad.buttons[button] = {
        pressed: true,
        value: 1
      };
      assert.equal(input.poll().pressed[action], true, `${ transition }: new press still works`);
    }
  }
  pads = [];
  input.clear();
  input.poll();
});
test('HORIPAD raw POV hat switches all weapons once per press and wraps', () => {
  input.clear();
  const pad = {
    index: 0,
    connected: true,
    mapping: '',
    id: 'HORIPAD 4 (Vendor: 0f0d Product: 006e)',
    buttons: Array.from({ length: 16 }, () => ({
      pressed: false,
      value: 0
    })),
    axes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 3.285714]
  };
  pads = [pad];
  const world = new CombatWorld();
  const weapons = Object.keys(WEAPONS);
  assert.equal(input.poll().pressed.weaponNext, false);
  for (let i = 1; i <= weapons.length; i++) {
    pad.axes[9] = -3 / 7;
    const frame = input.poll();
    assert.equal(frame.pressed.weaponNext, true);
    world.controls(frame, 0, 0);
    assert.equal(world.player.weapon, weapons[i % weapons.length]);
    assert.equal(input.poll().pressed.weaponNext, false);
    pad.axes[9] = 3.285714;
    assert.equal(input.poll().released.weaponNext, true);
  }
  pad.buttons[15] = {
    pressed: true,
    value: 1
  };
  assert.equal(input.poll().pressed.weaponNext, false);
  pads = [];
  input.clear();
});
test('raw hat decodes every direction and treats startup and neutral as released', () => {
  const pad = {
    mapping: '',
    buttons: [],
    axes: Array(10).fill(0)
  };
  const expected = [
    ['up'],
    ['up', 'right'],
    ['right'],
    ['right', 'down'],
    ['down'],
    ['down', 'left'],
    ['left'],
    ['left', 'up']
  ];
  for (let i = 0; i < 8; i++) {
    pad.axes[9] = -1 + i * 2 / 7;
    const d = readDpad(pad);
    for (const key of ['up', 'right', 'down', 'left']) {
      assert.equal(d[key], expected[i].includes(key));
    }
  }
  for (const neutral of [0, 3.285714]) {
    pad.axes[9] = neutral;
    assert.ok(Object.values(readDpad(pad)).every(v => !v));
  }
});
test('neutral raw hat does not steal input from the previously active standard pad', () => {
  input.clear();
  const standard = {
    index: 1,
    connected: true,
    mapping: 'standard',
    id: 'standard',
    buttons: [],
    axes: [0, 0, 0, 0]
  };
  pads = [standard];
  input.poll();
  pads.unshift({
    index: 0,
    connected: true,
    mapping: '',
    id: 'HORIPAD 4',
    buttons: [],
    axes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 3.285714]
  });
  input.poll();
  assert.equal(input.pad, standard);
  pads = [];
  input.clear();
});
test('D-pad right switches once per press and sticks do not switch weapons', () => {
  input.clear();
  const buttons = Array.from({ length: 16 }, () => ({
    pressed: false,
    value: 0
  }));
  pads = [{
      connected: true,
      mapping: 'standard',
      id: 'test pad',
      buttons,
      axes: [1, 0, 1, 0]
    }];
  assert.equal(input.poll().pressed.weaponNext, false);
  buttons[15] = {
    pressed: true,
    value: 1
  };
  assert.equal(input.poll().pressed.weaponNext, true);
  assert.equal(input.poll().pressed.weaponNext, false);
  buttons[15] = {
    pressed: false,
    value: 0
  };
  input.poll();
  buttons[15] = {
    pressed: true,
    value: 1
  };
  assert.equal(input.poll().pressed.weaponNext, true);
  pads = [];
  input.clear();
});

function key(type, code, repeat = false) {
  for (const h of handlers[type] || []) {
    h({
      code,
      repeat,
      target: { tagName: 'BODY' },
      preventDefault() {
      }
    });
  }
}
test('D-pad left switches shields once per press for standard and raw HORIPAD controllers', () => {
  for (const mapping of ['standard', '']) {
    input.clear();
    const pad = {
      index: 0,
      connected: true,
      mapping,
      id: mapping ? 'standard' : 'HORIPAD 4',
      buttons: Array.from({ length: 16 }, () => ({
        pressed: false,
        value: 0
      })),
      axes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 3.285714]
    };
    pads = [pad];
    input.poll();
    const world = new CombatWorld();
    const shields = Object.keys(SHIELDS);
    for (let i = 1; i <= shields.length; i++) {
      if (mapping) {
        pad.buttons[14] = {
          pressed: true,
          value: 1
        };
      } else {
        pad.axes[9] = 5 / 7;
      }
      const frame = input.poll();
      assert.equal(frame.pressed.shieldNext, true);
      world.controls(frame, 0, 0);
      assert.equal(world.player.shield, shields[i % shields.length]);
      assert.equal(input.poll().pressed.shieldNext, false);
      if (mapping) {
        pad.buttons[14] = {
          pressed: false,
          value: 0
        };
      } else {
        pad.axes[9] = 3.285714;
      }
      assert.equal(input.poll().released.shieldNext, true);
    }
  }
  pads = [];
  input.clear();
});
test('Z selects the next shield and ignores keyboard repeat', () => {
  input.clear();
  key('keydown', 'KeyZ');
  assert.equal(input.poll().pressed.shieldNext, true);
  key('keydown', 'KeyZ', true);
  assert.equal(input.poll().pressed.shieldNext, false);
  key('keyup', 'KeyZ');
  assert.equal(input.poll().released.shieldNext, true);
  input.clear();
});
test('very short key taps retain both down and up edges before a render poll', () => {
  input.clear();
  key('keydown', 'KeyJ');
  key('keyup', 'KeyJ');
  const f = input.poll();
  assert.equal(f.pressed.light, true);
  assert.equal(f.released.light, true);
  assert.equal(!!f.held.light, false);
  assert.equal(input.drainHistory().filter(e => e.key === 'KeyJ').length, 2);
  assert.equal(!!input.poll().pressed.light, false);
});
test('two attack taps before one poll preserve both presses', () => {
  input.clear();
  key('keydown', 'KeyJ');
  key('keyup', 'KeyJ');
  key('keydown', 'KeyJ');
  key('keyup', 'KeyJ');
  const frame = input.poll();
  assert.equal(frame.pressed.light, true);
  assert.equal(frame.attackPressCounts.light, 2);
  assert.equal(input.poll().attackPressCounts.light, 0);
});
test('a keyboard attack and the same gamepad attack both count in one poll', () => {
  input.clear();
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  buttons[5] = { pressed: true, value: 1 };
  pads = [{ connected: true, mapping: 'standard', id: 'test pad', buttons, axes: [0, 0, 0, 0] }];
  key('keydown', 'KeyJ');
  const frame = input.poll();
  assert.equal(frame.pressed.light, true);
  assert.equal(frame.attackPressCounts.light, 2);
  assert.equal(input.poll().attackPressCounts.light, 0);
  key('keyup', 'KeyJ');
  pads = [];
  input.poll();
});
test('keyboard repeat does not create extra attack edges', () => {
  input.clear();
  key('keydown', 'KeyK');
  input.poll();
  key('keydown', 'KeyK', true);
  assert.equal(!!input.poll().pressed.heavy, false);
  key('keyup', 'KeyK');
  input.poll();
});
test('standard gamepad buttons map attacks, guard, parry, dodge and lock correctly', () => {
  for (const [button, action] of [
      [5, 'light'],
      [7, 'heavy'],
      [4, 'guard'],
      [6, 'parry'],
      [1, 'dodge'],
      [11, 'lock'],
      [3, 'stance'],
      [2, 'heal']
    ]) {
    input.clear();
    const buttons = Array.from({ length: 16 }, () => ({
      pressed: false,
      value: 0
    }));
    buttons[button] = {
      pressed: true,
      value: 1
    };
    pads = [{
        connected: true,
        mapping: 'standard',
        id: 'test pad',
        buttons,
        axes: [0, 0, 0, 0]
      }];
    assert.equal(input.poll().pressed[action], true);
    buttons[button] = {
      pressed: false,
      value: 0
    };
    assert.equal(input.poll().released[action], true);
  }
  pads = [];
});
test('analog deadzone rejects drift, preserves normalized full travel', () => {
  input.clear();
  pads = [{
      connected: true,
      mapping: 'standard',
      id: 'test pad',
      buttons: [],
      axes: [0.1, -0.12, 0.04, 0.03]
    }];
  assert.deepEqual(input.poll().move, {
    x: 0,
    y: 0
  });
  pads[0].axes = [1, -1, 0, 0];
  const f = input.poll();
  assert.ok(Math.abs(Math.hypot(f.move.x, f.move.y) - 1) < 1e-10);
  assert.equal(input.device, 'gamepad');
  pads = [];
  input.clear();
});
test('simultaneous directional dodge releases retain the last movement direction', () => {
  input.clear();
  key('keydown', 'KeyA');
  key('keydown', 'Space');
  key('keyup', 'KeyA');
  key('keyup', 'Space');
  const f = input.poll();
  assert.deepEqual(f.dodgeMove, {
    x: -1,
    y: 0
  });
  assert.equal(f.released.dodge, true);
});
test('A confirms repeatedly on the active pad with an idle pad connected first', () => {
  input.clear();
  pads = [0, 1].map(index => ({
    index,
    connected: true,
    mapping: 'standard',
    id: `pad ${ index }`,
    buttons: Array.from({ length: 16 }, () => ({
      pressed: false,
      value: 0
    })),
    axes: [0, 0, 0, 0]
  }));
  input.poll();
  for (let attempt = 0; attempt < 2; attempt++) {
    pads[1].buttons[0] = {
      pressed: true,
      value: 1
    };
    assert.equal(input.poll().pressed.confirm, true);
    assert.equal(input.pad.index, 1);
    assert.equal(input.poll().pressed.confirm, false);
    pads[1].buttons[0] = {
      pressed: false,
      value: 0
    };
    assert.equal(input.poll().released.confirm, true);
    assert.equal(input.pad.index, 1);
  }
  pads = [];
  input.clear();
});
test('raw HORIPAD uses cross for confirm, circle for cancel, and square does not confirm', () => {
  input.clear();
  const pad = {
    index: 0,
    connected: true,
    mapping: '',
    id: 'HORIPAD 4 (Vendor: 0f0d Product: 006e)',
    buttons: Array.from({ length: 16 }, () => ({
      pressed: false,
      value: 0
    })),
    axes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 3.285714]
  };
  pads = [pad];
  input.poll();
  for (const [button, action] of [[0,'heal'], [1,'confirm'], [2,'dodge']]) {
    pad.buttons[button] = {
      pressed: true,
      value: 1
    };
    const frame = input.poll();
    assert.equal(frame.pressed[action], true);
    assert.equal(!!frame.pressed.confirm, button === 1);
    assert.equal(!!frame.pressed.dodge, button === 2);
    assert.equal(input.poll().pressed[action], false);
    pad.buttons[button] = {
      pressed: false,
      value: 0
    };
    assert.equal(input.poll().released[action], true);
  }
  pads = [];
  input.clear();
});
test('left mouse matches J attack edges and captures directional attacks without affecting menus', () => {
  input.clear();
  pads = [];
  const mouseHandlers = {};
  let playing = false;
  input.bindCombatMouse({
    addEventListener(name, fn) {
      mouseHandlers[name] = fn;
    }
  }, () => playing);
  const down = button => mouseHandlers.mousedown({
    button,
    preventDefault() {
    }
  });
  const up = () => {
    for (const fn of handlers.mouseup || []) {
      fn({ button: 0 });
    }
  };
  down(0);
  assert.equal(input.poll().pressed.light, false);
  playing = true;
  down(2);
  assert.equal(input.poll().pressed.light, false);
  key('keydown', 'KeyW');
  down(0);
  up();
  const tap = input.poll();
  assert.equal(tap.pressed.light, true);
  assert.equal(tap.released.light, true);
  assert.deepEqual(tap.actionMove, {
    x: 0,
    y: -1
  });
  assert.equal(!!tap.held.light, false);
  down(0);
  assert.equal(input.poll().pressed.light, true);
  assert.equal(input.poll().pressed.light, false);
  input.clear();
  up();
  assert.equal(input.poll().pressed.light, false);
});
test('dpad up selects armor once per press on standard and raw controllers', () => {
  for (const mapping of ['standard', '']) {
    pads = [];
    input.clear();
    input.poll();
    const pad = {
      index: 0,
      connected: true,
      mapping,
      id: mapping ? 'standard' : 'HORIPAD 4',
      buttons: Array.from({ length: 16 }, () => ({
        pressed: false,
        value: 0
      })),
      axes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 3.285714]
    };
    pads = [pad];
    input.poll();
    if (mapping) {
      pad.buttons[12] = {
        pressed: true,
        value: 1
      };
    } else {
      pad.axes[9] = -1;
    }
    const frame = input.poll();
    assert.equal(frame.pressed.armorNext, true);
    assert.equal(input.poll().pressed.armorNext, false);
    if (mapping) {
      pad.buttons[12] = {
        pressed: false,
        value: 0
      };
    } else {
      pad.axes[9] = 3.285714;
    }
    assert.equal(input.poll().released.armorNext, true);
  }
  pads = [];
  input.clear();
  input.poll();
});
