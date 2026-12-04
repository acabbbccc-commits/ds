import { Capacitor, SystemBars } from '@capacitor/core';
import { BOSS_PATTERNS } from '../../ember-combat/src/data/witch.js';

const attackActions = ['light', 'heavy'];
const directionMemoryMs = 100;
const baseActions = [
  ['heal', '回復'],
  ['lock', 'ロック'],
  ['stance', '持ち替え', '片手持ち・両手持ち切替'],
  ['parry', 'パリィ'],
  ['guard', 'ガード', '長押しでガード'],
  ['dodge', '回避', '短押しで回避・移動中の長押しでダッシュ']
];
const attackButtons = [
  ['heavy', 'K 強攻撃', '強攻撃'],
  ['light', 'J 通常攻撃', '通常攻撃']
];
const equipmentActions = [
  ['weaponNext', '武器', '武器切替'],
  ['shieldNext', '盾', '盾切替'],
  ['armorNext', '防具', '防具切替'],
  ['summon', '召喚']
];
const mousePrimary = event => event.pointerType !== 'mouse' || event.button === 0;
const centered = () => ({ x: 0, y: 0 });
const hasDirection = ({ x, y }) => x !== 0 || y !== 0;

function group(className, label) {
  const node = document.createElement('div');
  node.className = className;
  node.setAttribute('role', 'group');
  node.setAttribute('aria-label', label);
  return node;
}

function actionButton(label, accessibleLabel) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.setAttribute('aria-label', accessibleLabel ?? label);
  return button;
}

function stickControl(id, label) {
  const element = document.createElement('div');
  element.dataset.mobileStick = id;
  element.setAttribute('role', 'img');
  element.setAttribute('aria-label', `${label}スティック。傾けたい方向にドラッグ`);
  const thumb = document.createElement('span');
  thumb.className = 'mobile-stick-thumb';
  const caption = document.createElement('span');
  caption.className = 'mobile-stick-label';
  caption.textContent = label;
  element.append(thumb, caption);
  return { element, thumb, direction: centered(), pointer: null };
}

function addMobileGuide() {
  const guide = document.createElement('section');
  guide.className = 'mobile-guide';
  guide.innerHTML = `
    <h3>タッチ操作</h3>
    <dl>
      <dt>左スティック</dt><dd>移動。敵に向かって入れた直後の通常攻撃でキック、強攻撃でジャンプ攻撃</dd>
      <dt>右スティック</dt><dd>視点操作。ロック中に左右で対象を切替</dd>
      <dt>回避</dt><dd>短押しで回避。移動しながら長押しでダッシュ</dd>
      <dt>ガード・パリィ</dt><dd>押し続けてガード。敵の攻撃に合わせてパリィ</dd>
      <dt>J 通常攻撃・K 強攻撃</dt><dd>コンボの J / K に対応。武器によっては短押しと長押しで技が変化</dd>
      <dt>持ち替え・武器・盾・防具</dt><dd>片手／両手または装備を切替</dd>
      <dt>回復・ロック・メニュー</dt><dd>エスト瓶を使う、敵を捕捉・解除する、戦闘を一時停止する</dd>
      <dt>魔女・サモナー</dt><dd>魔女は技のボタンをタップ。サモナーは召喚ボタンで味方を呼ぶ</dd>
    </dl>`;
  document.querySelector('#controls-dialog .dialog-heading').after(guide);
}

function mountFullscreenToggle() {
  if (Capacitor.getPlatform() !== 'android') return;
  const button = document.getElementById('fullscreen-button');
  let immersive = false;
  async function setImmersive(next) {
    button.disabled = true;
    try {
      if (next) await SystemBars.hide();
      else await SystemBars.show();
      immersive = next;
      button.setAttribute('aria-pressed', String(immersive));
      button.title = immersive ? '全画面を解除' : '全画面';
    } catch (error) {
      console.warn('Android system bars could not be updated', error);
    } finally {
      button.disabled = false;
    }
  }
  button.onclick = () => setImmersive(!immersive);
  void setImmersive(true);
}

export function mountMobileControls(context) {
  const { input, world } = context;
  const body = document.body;
  const overlay = group('mobile-controls', '戦闘のタッチ操作');
  overlay.id = 'mobile-controls';
  overlay.hidden = true;
  body.classList.add('mobile-build');
  const menu = document.getElementById('pause-button');
  menu.dataset.mobileAction = 'menu';
  menu.hidden = true;

  const move = stickControl('move', '移動');
  const camera = stickControl('camera', 'カメラ');
  const equipment = group('mobile-equipment', '装備切替');
  const actions = group('mobile-actions', '戦闘操作');
  const attacks = group('mobile-attacks', '通常攻撃と強攻撃');
  const spells = group('mobile-spells', '魔女の攻撃');
  const right = group('mobile-right', '戦闘操作とカメラ');
  right.append(actions, camera.element);
  overlay.append(equipment, spells, move.element, right);
  body.append(overlay, menu);
  addMobileGuide();
  mountFullscreenToggle();

  let lastDirection = centered();
  let lastDirectionAt = -Infinity;
  let attackDirection = null;
  let dodgeDirection = null;
  let currentLayout = '';
  let pressed = {};
  let released = {};
  const active = new Set();
  const pointers = new Map();

  function rememberDirection() {
    if (hasDirection(move.direction)) {
      lastDirection = move.direction;
      lastDirectionAt = performance.now();
    }
  }

  function press(action) {
    active.add(action);
    pressed[action] = (pressed[action] ?? 0) + 1;
    if (attackActions.includes(action)) {
      attackDirection = hasDirection(move.direction) ? { value: move.direction, clock: world.clock } : null;
    }
    input.record('TOUCH', action, 'DOWN', action);
  }

  function release(action) {
    rememberDirection();
    active.delete(action);
    released[action] = true;
    if (action === 'dodge') {
      dodgeDirection = performance.now() - lastDirectionAt < directionMemoryMs
        ? { value: lastDirection, clock: world.clock } : null;
    }
    input.record('TOUCH', action, 'UP', action);
  }

  function cancelAction(action) {
    active.delete(action);
    delete pressed[action];
    delete released[action];
    if (attackActions.includes(action)) {
      delete world.attackHolds[action];
      attackDirection = null;
    }
    if (action === 'dodge') {
      world.dodgeHold = 0;
      world.dodgeDir = null;
      dodgeDirection = null;
    }
    input.record('TOUCH', action, 'CANCEL', action);
  }

  function finishPointer(id, cancelled) {
    const pointer = pointers.get(id);
    if (!pointer) return;
    pointers.delete(id);
    const { element, finish } = pointer;
    delete element.dataset.active;
    finish(cancelled);
    if (element.hasPointerCapture(id)) element.releasePointerCapture(id);
  }

  function bindPointer(element, start, finish) {
    element.addEventListener('pointerdown', event => {
      if (!mousePrimary(event) || element.dataset.active !== undefined || overlay.hidden) return;
      event.preventDefault();
      element.setPointerCapture(event.pointerId);
      element.dataset.active = '';
      pointers.set(event.pointerId, { element, finish });
      start(event);
    });
    element.addEventListener('pointerup', event => finishPointer(event.pointerId, false));
    element.addEventListener('pointercancel', event => finishPointer(event.pointerId, true));
    element.addEventListener('lostpointercapture', event => finishPointer(event.pointerId, true));
    element.addEventListener('contextmenu', event => event.preventDefault());
  }

  function placeStick(stick, event) {
    const { x, y, width, height } = stick.bounds;
    const range = Math.min(width, height) * 0.33;
    const dx = (event.clientX - x - width / 2) / range;
    const dy = (event.clientY - y - height / 2) / range;
    const magnitude = Math.hypot(dx, dy);
    const distance = Math.max(0, (Math.min(1, magnitude) - 0.12) / 0.88);
    stick.direction = distance ? { x: dx * distance / magnitude, y: dy * distance / magnitude } : centered();
    stick.thumb.style.transform = `translate(${stick.direction.x * range}px, ${stick.direction.y * range}px)`;
    if (stick === move) rememberDirection();
  }

  for (const [id, stick] of [['move', move], ['camera', camera]]) {
    bindPointer(stick.element, event => {
      stick.pointer = event.pointerId;
      stick.bounds = stick.element.getBoundingClientRect();
      placeStick(stick, event);
      input.record('TOUCH', id, 'DOWN', id);
    }, cancelled => {
      if (stick === move) rememberDirection();
      stick.pointer = null;
      stick.direction = centered();
      stick.thumb.style.transform = '';
      input.record('TOUCH', id, cancelled ? 'CANCEL' : 'UP', id);
    });
    stick.element.addEventListener('pointermove', event => {
      if (stick.pointer === event.pointerId) placeStick(stick, event);
    });
  }

  function bindTap(button, activate, finish = () => {}) {
    bindPointer(button, activate, finish);
    // Keyboard and accessibility activation produces a click without a pointer sequence.
    button.addEventListener('click', event => {
      if (event.detail !== 0 || button.dataset.active !== undefined || overlay.hidden) return;
      activate();
      finish(false);
    });
  }

  function addActions(parent, entries) {
    for (const [action, label, accessibleLabel] of entries) {
      const button = actionButton(label, accessibleLabel);
      button.dataset.mobileAction = action;
      bindTap(button, () => press(action), cancelled => cancelled ? cancelAction(action) : release(action));
      parent.append(button);
    }
  }

  addActions(equipment, equipmentActions);
  addActions(actions, baseActions);
  addActions(attacks, attackButtons);
  actions.append(attacks);
  const summon = equipment.querySelector('[data-mobile-action="summon"]');
  const equipmentSwitches = [...equipment.children].filter(button => button !== summon);
  const witchHiddenActions = [...actions.children].filter(button => ['stance', 'guard'].includes(button.dataset.mobileAction));
  for (const { id, name } of BOSS_PATTERNS) {
    const button = actionButton(name);
    button.dataset.mobileSpell = id;
    bindTap(button, () => {
      const code = context.witchPlayer.bindings.find(binding => binding.id === id)?.key;
      if (!code) return;
      // The witch consumes queued key edges itself so these taps honor the current binding.
      window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
      input.record('TOUCH', id, 'TAP', id);
    });
    spells.append(button);
  }

  function clearTouch() {
    for (const id of pointers.keys()) finishPointer(id, true);
    active.clear();
    pressed = {};
    released = {};
    attackDirection = dodgeDirection = null;
    lastDirection = centered();
    lastDirectionAt = -Infinity;
  }

  function updateLayout() {
    const playing = context.mode === 'play' && !world.finished && !body.classList.contains('modal')
      && !body.classList.contains('cutscene-active');
    const previewing = world.knightDrill?.mode === 'preview' || world.enemyDrill?.mode === 'preview';
    const witch = Boolean(world.player.witchPlayer);
    const combo = world.comboState.session;
    const comboInput = Boolean(combo && combo.phase !== 'executing');
    const layout = !playing || world.enemyDrill?.mode === 'preview' ? 'hidden'
      : world.npcTeamBattle || previewing || !context.equipmentLab.panel.hidden ? 'menu'
      : witch && combo ? 'witch-combo'
      : witch ? 'witch'
      : world.player.summonerPlayer ? 'summoner'
      : 'combat';
    if (layout === currentLayout && actions.classList.contains('combo-input') === comboInput) return;
    if (layout === 'hidden' || layout === 'menu') clearTouch();
    currentLayout = layout;
    overlay.hidden = layout === 'hidden' || layout === 'menu';
    menu.hidden = layout === 'hidden';
    overlay.dataset.layout = layout;
    actions.classList.toggle('combo-input', comboInput);
    summon.hidden = layout !== 'summoner';
    spells.hidden = layout !== 'witch';
    for (const control of [...witchHiddenActions, ...equipmentSwitches]) control.hidden = witch;
    attacks.hidden = layout === 'witch';
    equipment.hidden = witch;
    for (const [id, { element }] of pointers) {
      const parent = element.parentElement;
      if (element.hidden || parent.hidden || (comboInput && parent === actions)) finishPointer(id, true);
    }
  }

  const originalClear = input.clear.bind(input);
  input.clear = () => {
    clearTouch();
    originalClear();
  };

  const originalPoll = input.poll.bind(input);
  input.poll = () => {
    updateLayout();
    const frame = originalPoll();
    if (overlay.hidden) return frame;
    if (hasDirection(move.direction)) frame.move = move.direction;
    if (hasDirection(camera.direction)) frame.camera = camera.direction;
    for (const action of active) frame.held[action] = true;
    for (const action of Object.keys(pressed)) frame.pressed[action] = true;
    for (const action of Object.keys(released)) {
      if (!frame.held[action]) frame.released[action] = true;
    }
    for (const action of attackActions) frame.attackPressCounts[action] += pressed[action] ?? 0;
    // Fixed-step edges can wait across render frames before combat consumes them.
    if (attackDirection?.clock === world.clock) frame.actionMove = attackDirection.value;
    else attackDirection = null;
    if (dodgeDirection?.clock === world.clock) frame.dodgeMove = dodgeDirection.value;
    else dodgeDirection = null;
    pressed = {};
    released = {};
    return frame;
  };
}
