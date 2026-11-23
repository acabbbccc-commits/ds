import { COMBO_BUTTONS } from '../data/combo.js';

const STICK_DEADZONE = 0.18;
const STICK_ACTIVE_RANGE = 0.82;
const RAW_HAT_AXIS_INDEX = 9;
const INPUT_HISTORY_LIMIT = 250;
const DODGE_DIRECTION_MEMORY_MS = 100;
const AXIS_HISTORY_INTERVAL_MS = 120;
const STANDARD_GAMEPAD_BUTTON_ACTIONS = {
  0: 'confirm',
  1: 'dodge',
  2: 'heal',
  3: 'stance',
  4: 'guard',
  5: 'light',
  6: 'parry',
  7: 'heavy',
  8: 'help',
  9: 'menu',
  11: 'lock',
  12: 'armorNext',
  14: 'shieldNext',
  15: 'weaponNext'
};
const RAW_PLAYSTATION_BUTTON_ACTIONS = {
  ...STANDARD_GAMEPAD_BUTTON_ACTIONS,
  0: 'heal',
  1: 'confirm',
  2: 'dodge'
};
const usesRawPlayStationMapping = pad => pad.mapping !== 'standard' && (/HORIPAD|Sony|DualShock|DualSense|Wireless Controller|054c/i.test(pad.id) || Number.isFinite(pad.axes[RAW_HAT_AXIS_INDEX]));
const KEYBOARD_ACTIONS = {
  Enter: 'confirm',
  Space: 'dodge',
  KeyE: 'heal',
  KeyF: 'stance',
  KeyQ: 'guard',
  KeyJ: 'light',
  KeyR: 'parry',
  KeyK: 'heavy',
  Tab: 'lock',
  Escape: 'menu',
  KeyH: 'help',
  KeyC: 'summon',
  Digit1: 'light',
  Digit2: 'heavy',
  KeyZ: 'shieldNext'
};
const actionForKey = code => KEYBOARD_ACTIONS[code] || (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(code) ? 'move' : code.startsWith('Arrow') ? 'camera' : 'unmapped');

export function readDpad(pad) {
  if (pad.mapping !== 'standard' && Number.isFinite(pad.axes[RAW_HAT_AXIS_INDEX])) {
    const hatAxis = pad.axes[RAW_HAT_AXIS_INDEX];
    return {
      up: hatAxis !== 0 && (hatAxis >= -1 && hatAxis < -0.7 || hatAxis >= 0.95 && hatAxis <= 1),
      right: hatAxis >= -0.75 && hatAxis < -0.1,
      down: hatAxis !== 0 && hatAxis >= -0.2 && hatAxis < 0.45,
      left: hatAxis >= 0.4 && hatAxis <= 1
    };
  }
  const isButtonPressed = i => !!(pad.buttons[i]?.pressed || pad.buttons[i]?.value > 0.4);
  return {
    up: isButtonPressed(12),
    down: isButtonPressed(13),
    left: isButtonPressed(14),
    right: isButtonPressed(15)
  };
}

function hasGamepadActivity(gamepad) {
  const buttonPressed = gamepad.buttons.some(button => button.pressed || button.value > 0.4);
  const stickMoved = gamepad.axes.some((axis, index) => index !== RAW_HAT_AXIS_INDEX && Math.abs(axis) <= 1 && Math.abs(axis) > 0.25);
  const dpadPressed = Object.values(readDpad(gamepad)).some(Boolean);
  return buttonPressed || stickMoved || dpadPressed;
}

function selectGamepad(pads, previousPad) {
  const connected = Array.from(pads).filter(gamepad => gamepad?.connected);
  return connected.find(gamepad => hasGamepadActivity(gamepad) && gamepad.mapping === 'standard') || connected.find(hasGamepadActivity) || connected.find(gamepad => gamepad.index === previousPad?.index && gamepad.id === previousPad?.id) || connected.find(gamepad => gamepad.mapping === 'standard') || connected[0];
}

function normalizeStickAxis(value) {
  if (Math.abs(value || 0) < STICK_DEADZONE) {
    return 0;
  }
  return Math.sign(value) * (Math.abs(value) - STICK_DEADZONE) / STICK_ACTIVE_RANGE;
}

export class Input {
  constructor() {
    this.keys = new Set();
    this.held = {};
    this.pressed = {};
    this.released = {};
    this.previous = {};
    this.device = 'keyboard';
    this.pad = null;
    this.label = '';
    this.enabled = true;
    this.queuedPressed = {};
    this.queuedReleased = {};
    this.history = [];
    this.padButtons = [];
    this.padAxes = [];
    this.axisAt = 0;
    addEventListener('keydown', event => {
      if (/INPUT|SELECT/.test(event.target.tagName)) {
        return;
      }
      if (KEYBOARD_ACTIONS[event.code] || ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
        event.preventDefault();
      }
      this.keys.add(event.code);
      if (!event.repeat) {
        this.device = 'keyboard';
        const action = KEYBOARD_ACTIONS[event.code];
        if (action) {
          this.queuedPressed[action] = (this.queuedPressed[action] ?? 0) + 1;
        }
        this.rememberMove();
        if (['light', 'heavy'].includes(KEYBOARD_ACTIONS[event.code])) {
          this.actionMove = this.keyMove();
        }
        this.record('KEY', event.code, 'DOWN', actionForKey(event.code));
      }
    });
    addEventListener('keyup', event => {
      this.rememberMove();
      this.keys.delete(event.code);
      if (KEYBOARD_ACTIONS[event.code]) {
        this.queuedReleased[KEYBOARD_ACTIONS[event.code]] = true;
      }
      if (KEYBOARD_ACTIONS[event.code] === 'dodge' && performance.now() - (this.moveAt || 0) < DODGE_DIRECTION_MEMORY_MS) {
        this.dodgeMove = this.lastMove;
      }
      this.record('KEY', event.code, 'UP', actionForKey(event.code));
    });
    addEventListener('blur', () => this.clear());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.clear();
      }
    });
  }
  clear() {
    this.mouseLight = false;
    this.keys.clear();
    this.held = {};
    this.pressed = {};
    this.released = {};
    this.queuedPressed = {};
    this.queuedReleased = {};
    this.actionMove = null;
    this.dodgeMove = null;
    this.lastMove = null;
    this.moveAt = 0;
    this.testLatch = 'none';
  }
  bindCombatMouse(target, isPlaying) {
    target.addEventListener('mousedown', event => {
      if (event.button !== 0 || !isPlaying() || this.mouseLight) {
        return;
      }
      event.preventDefault();
      this.mouseLight = true;
      this.device = 'keyboard';
      this.queuedPressed.light = (this.queuedPressed.light ?? 0) + 1;
      this.rememberMove();
      this.actionMove = this.keyMove();
      this.record('MOUSE', 'LEFT', 'DOWN', 'light');
    });
    addEventListener('mouseup', event => {
      if (event.button !== 0 || !this.mouseLight) {
        return;
      }
      this.mouseLight = false;
      this.queuedReleased.light = true;
      this.record('MOUSE', 'LEFT', 'UP', 'light');
    });
  }
  setTestLatch(value) {
    this.testLatch = value;
    this.record('TEST', 'INPUT HOLD', 'SET', value);
  }
  keyMove() {
    return {
      x: (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0),
      y: (this.keys.has('KeyS') ? 1 : 0) - (this.keys.has('KeyW') ? 1 : 0)
    };
  }
  rememberMove() {
    const move = this.keyMove();
    if (move.x || move.y) {
      this.lastMove = move;
      this.moveAt = performance.now();
    }
  }
  record(source, key, edge, action = '') {
    this.history.push({
      at: performance.now(),
      source,
      key,
      edge,
      action
    });
    if (this.history.length > INPUT_HISTORY_LIMIT) {
      this.history.shift();
    }
  }
  drainHistory() {
    return this.history.splice(0);
  }
  poll() {
    const pads = navigator.getGamepads?.() || [];
    const previousPad = this.pad;
    this.pad = selectGamepad(pads, previousPad);
    if (this.pad && previousPad && (this.pad.index !== previousPad.index || this.pad.id !== previousPad.id)) {
      this.previous = {};
      this.padButtons = [];
      this.padAxes = [];
    }
    const heldActions = {};
    const attackPressCounts = Object.fromEntries(COMBO_BUTTONS.map(button => [button, this.queuedPressed[button] ?? 0]));
    for (const [key, name] of Object.entries(KEYBOARD_ACTIONS)) {
      if (this.keys.has(key)) {
        heldActions[name] = true;
      }
    }
    if (this.mouseLight) {
      heldActions.light = true;
    }
    let movementX = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    let movementY = (this.keys.has('KeyS') ? 1 : 0) - (this.keys.has('KeyW') ? 1 : 0);
    let cameraX = (this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('ArrowLeft') ? 1 : 0);
    let cameraY = (this.keys.has('ArrowDown') ? 1 : 0) - (this.keys.has('ArrowUp') ? 1 : 0);
    if (this.testLatch === 'forward' || this.testLatch === 'dash') {
      movementY = -1;
      if (this.testLatch === 'dash') {
        heldActions.dodge = true;
      }
    }
    if (this.testLatch === 'guard') {
      heldActions.guard = true;
    }
    this.dpad = {
      up: false,
      down: false,
      left: false,
      right: false
    };
    if (this.pad) {
      this.dpad = readDpad(this.pad);
      this.label = this.pad.id;
      const buttonMap = usesRawPlayStationMapping(this.pad) ? RAW_PLAYSTATION_BUTTON_ACTIONS : STANDARD_GAMEPAD_BUTTON_ACTIONS;
      const buttonLabels = [
        '×',
        'B / ○',
        'X / □',
        'Y / △',
        'LB / L1',
        'RB / R1',
        'LT / L2',
        'RT / R2',
        'VIEW',
        'MENU',
        'L3',
        'R3',
        'D↑',
        'D↓',
        'D←',
        'D→'
      ];
      if (usesRawPlayStationMapping(this.pad)) {
        buttonLabels.splice(0, 4, '□', '×', '○', '△');
      }
      this.pad.buttons.forEach((button, i) => {
        const down = button.pressed || button.value > 0.4;
        if (down !== !!this.padButtons[i]) {
          const action = buttonMap[i];
          if (down && COMBO_BUTTONS.includes(action)) attackPressCounts[action]++;
          this.record('PAD', buttonLabels[i] || `B${ i }`, down ? 'DOWN' : 'UP', action || 'navigation');
        }
        this.padButtons[i] = down;
      });
      const quantizedAxes = this.pad.axes.slice(0, 4).map(value => Math.abs(value) < STICK_DEADZONE ? 0 : Math.round(value * 4) / 4);
      if (quantizedAxes.some((v, i) => v !== (this.padAxes[i] || 0)) && performance.now() > this.axisAt) {
        this.record('PAD', 'STICKS', 'AXIS', `L ${ quantizedAxes.slice(0, 2).join(', ') } · R ${ quantizedAxes.slice(2).join(', ') }`);
        this.padAxes = quantizedAxes;
        this.axisAt = performance.now() + AXIS_HISTORY_INTERVAL_MS;
      }
      const leftStickX = normalizeStickAxis(this.pad.axes[0]);
      const leftStickY = normalizeStickAxis(this.pad.axes[1]);
      if (Math.hypot(leftStickX, leftStickY) > 0.05) {
        movementX = leftStickX;
        movementY = leftStickY;
        this.device = 'gamepad';
      }
      if (Math.abs(normalizeStickAxis(this.pad.axes[2])) + Math.abs(normalizeStickAxis(this.pad.axes[3])) > 0.05) {
        this.device = 'gamepad';
      }
      cameraX += normalizeStickAxis(this.pad.axes[2]);
      cameraY += normalizeStickAxis(this.pad.axes[3]);
      for (const [buttonIndex, name] of Object.entries(buttonMap)) {
        if (+buttonIndex < 12 && (this.pad.buttons[buttonIndex]?.pressed || this.pad.buttons[buttonIndex]?.value > 0.4)) {
          heldActions[name] = true;
          this.device = 'gamepad';
        }
      }
      for (const [direction, action] of [['up','armorNext'], ['down','summon'], ['left','shieldNext'], ['right','weaponNext']]) {
        const down = this.dpad[direction];
        if (down) {
          heldActions[action] = true;
          this.device = 'gamepad';
        }
        if (down !== !!this.previous[action]) {
          this.record('PAD', `D-${ direction }`, down ? 'DOWN' : 'UP', action);
        }
      }
    } else {
      if (this.padButtons.some(Boolean)) {
        this.record('PAD', 'DISCONNECTED', '—');
      }
      this.padButtons = [];
      this.padAxes = [];
    }
    const movementMagnitude = Math.hypot(movementX, movementY);
    if (movementMagnitude > 1) {
      movementX /= movementMagnitude;
      movementY /= movementMagnitude;
    }
    this.pressed = {};
    this.released = {};
    for (const name of new Set([
        ...Object.values(KEYBOARD_ACTIONS),
        ...Object.values(STANDARD_GAMEPAD_BUTTON_ACTIONS),
        'armorNext'
      ])) {
      this.pressed[name] = !!this.queuedPressed[name] || !!heldActions[name] && !this.previous[name];
      this.released[name] = this.queuedReleased[name] || !heldActions[name] && !!this.previous[name];
    }
    this.held = heldActions;
    this.previous = { ...heldActions };
    this.queuedPressed = {};
    this.queuedReleased = {};
    const special = {
      actionMove: this.actionMove,
      dodgeMove: this.dodgeMove
    };
    this.actionMove = null;
    this.dodgeMove = null;
    return {
      move: {
        x: movementX,
        y: movementY
      },
      camera: {
        x: cameraX,
        y: cameraY
      },
      held: heldActions,
      pressed: this.pressed,
      attackPressCounts,
      released: this.released,
      ...special
    };
  }
  rumble(strength = 0.3, ms = 100) {
    this.pad?.vibrationActuator?.playEffect('dual-rumble', {
      duration: ms,
      strongMagnitude: strength,
      weakMagnitude: strength * 0.6
    }).catch(() => {
    });
  }
}
