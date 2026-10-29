import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CombatWorld, actor } from '../src/combat/world.js';
import { MOVES, ENEMY_ACTIONS } from '../src/data/moves.js';
import { WEAPONS, LEGACY_WEAPON_IDS } from '../src/data/weapons.js';
import { WAVE_DIFFICULTIES } from '../src/data/waves.js';
import { installPatch2 } from '../src/patches/Patch2.js';
import { installParryRiposteAssist } from '../src/patches/parry-riposte-assist.js';
import { keyboardMenuInput, moveMenuFocus } from '../src/ui/menu-input.js';
import { confirmTitle } from '../src/ui/title-input.js';

// Minimal DOM adapter: tests run in Node and activate the real button callbacks.
class Element {
  constructor(doc, tag) {
    this.doc = doc; this.tagName = tag.toUpperCase(); this.children = [];
    this.dataset = {}; this.style = {}; this.attributes = {}; this.listeners = [];
  }
  set textContent(value) { this.text = value; this.children = []; }
  get textContent() { return (this.text || '') + this.children.map(child => child.textContent).join(''); }
  append(...children) { for (const child of children) { child.parent = this; this.children.push(child); } }
  after(child) { child.parent = this.parent; this.parent.children.splice(this.parent.children.indexOf(this) + 1, 0, child); }
  remove() { if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = null; }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(type, fn, capture) { this.listeners.push({ type, fn, capture }); }
  removeEventListener(type, fn, capture) { this.listeners = this.listeners.filter(listener => listener.type !== type || listener.fn !== fn || listener.capture !== capture); }
  click() {
    for (const listener of this.listeners) if (listener.type === 'click' && listener.capture) listener.fn();
    this.onclick?.();
    for (const listener of this.listeners) if (listener.type === 'click' && !listener.capture) listener.fn();
  }
  focus() { this.doc.activeElement = this; }
}

function fixture({ enabled = true, assist = false } = {}) {
  const world = new CombatWorld({ weapon: 'blackKnightSword' });
  if (assist) installParryRiposteAssist(world);
  const originalMethods = Object.fromEntries(['startMove', 'spend', 'reset'].map(name => [name, world[name]]));
  const doc = { activeElement: null, createElement(tag) { return new Element(this, tag); } };
  doc.root = doc.createElement('main');
  doc.getElementById = id => {
    const find = element => element.id === id ? element : element.children.map(find).find(Boolean);
    return find(doc.root);
  };
  const description = doc.createElement('p'); description.id = 'wave-description'; doc.root.append(description);
  const waveButtons = Object.keys(WAVE_DIFFICULTIES).map(difficulty => {
    const button = doc.createElement('button'); button.dataset.waveDifficulty = difficulty;
    button.onclick = () => world.reset({ weapon: 'blackKnightSword', mode: 'wave', waveDifficulty: difficulty });
    return button;
  });
  const normalButtons = [...waveButtons];
  const remove = installPatch2({ world, waveButtons, document: doc, enabled });
  return { world, doc, waveButtons, normalButtons, variants: waveButtons.slice(4), remove, originalMethods };
}

function perform(world, weapon = 'blackKnightSword', input = 'light', twoHand = false) {
  const a = world.player;
  world.enemies = []; world.setState(a, 'idle'); world.equip(a, { weapon });
  a.twoHand = twoHand; a.stamina = 1000;
  const button = input.replace('Hold', '');
  const controls = (pressed, held, released = {}, dt = .01) => world.controls({ pressed, held, released, move: { x: 0, y: 0 } }, dt, 0);
  controls({ [button]: true }, { [button]: true });
  if (input.endsWith('Hold')) controls({}, { [button]: true }, {}, .36);
  else controls({}, {}, { [button]: true });
  assert.equal(a.state, 'attack');
  return a;
}

for (const [index, difficulty] of Object.keys(WAVE_DIFFICULTIES).entries()) {
  test(`Patch2 ${difficulty}: real inputs double named attack costs and preserve power/speed in both grips`, () => {
    const { world, variants } = fixture();
    variants[index].click();
    assert.equal(world.waveMode, true); assert.equal(world.waveDifficulty, difficulty);
    assert.equal(world.wave, 1); assert.ok(world.enemies.every(enemy => WAVE_DIFFICULTIES[difficulty].types.includes(enemy.type)));
    for (const weapon of ['blackKnightSword', 'balderSideSword', 'rapier', 'heavyKnightMace', 'heavyKnightGreatsword', 'silverKnightSword', 'silverKnightSpear']) {
      for (const twoHand of [false, true]) for (const input of ['light', 'lightHold', 'heavy', 'heavyHold']) {
        const a = perform(world, weapon, input, twoHand), source = MOVES[a.data.moveId];
        assert.equal(a.stamina, 1000 - source.player.cost * 2, `${weapon}/${input}`);
        for (const frame of [a.data, ...(a.data.windows || [])]) {
          assert.equal(frame.cost, source.player.cost * 2);
          assert.equal(frame.ar, WEAPONS[weapon].ar * (source.twoHanded ? 1.4 : 1) * (twoHand ? 1.08 : 1));
        }
        assert.equal(a.duration, source.duration / 4);
      }
    }
  });
}

test('Patch2 adds four labelled buttons to the shared keyboard/gamepad navigation list', () => {
  const { world, doc, waveButtons, variants, normalButtons } = fixture();
  assert.equal(waveButtons.length, 8); assert.deepEqual(waveButtons.slice(0, 4), normalButtons);
  assert.match(doc.getElementById('patch2-wave-description').textContent, /ネームド武器スタミナ消費2倍/);
  for (const [index, button] of variants.entries()) {
    assert.match(button.textContent, /ネームド武器スタミナ消費2倍/);
    assert.match(button.textContent, new RegExp(Object.values(WAVE_DIFFICULTIES)[index].label));
    moveMenuFocus(waveButtons, waveButtons[waveButtons.indexOf(button) - 1], 1);
    assert.equal(doc.activeElement, button);
    confirmTitle('gamepad', button, waveButtons, () => assert.fail('must activate selected variant'));
    assert.equal(world.waveDifficulty, button.dataset.patch2WaveDifficulty);
    keyboardMenuInput({ code: 'Enter', preventDefault() {}, stopImmediatePropagation() {} }, waveButtons, button, () => {});
    assert.equal(perform(world).data.cost, MOVES['blackKnight.combo'].player.cost * 2);
  }
});

test('Patch2 selection survives wave transitions and retry but clears on home and normal starts', () => {
  const { world, variants, normalButtons } = fixture();
  variants[2].click();
  for (const enemy of world.enemies) { enemy.hp = 0; world.kill(enemy); }
  world.step(1 / 120); assert.equal(world.wave, 2);
  assert.equal(perform(world).data.cost, MOVES['blackKnight.combo'].player.cost * 2);
  // main.js retry/restart passes a fresh options object, whereas world.reset() reuses options.
  world.reset({ weapon: 'blackKnightSword', mode: 'wave', waveDifficulty: 'hard' });
  assert.equal(perform(world).data.cost, MOVES['blackKnight.combo'].player.cost * 2);
  world.reset();
  assert.equal(perform(world).data.cost, MOVES['blackKnight.combo'].player.cost * 2);
  normalButtons[2].click();
  assert.equal(perform(world).data.cost, MOVES['blackKnight.combo'].player.cost);
  variants[0].click(); world.reset({ weapon: 'blackKnightSword' });
  assert.equal(perform(world).data.cost, MOVES['blackKnight.combo'].player.cost);
  world.reset({ weapon: 'blackKnightSword', mode: 'wave' });
  assert.equal(perform(world).data.cost, MOVES['blackKnight.combo'].player.cost);
});

test('Patch2 leaves ordinary weapons, other actions and unmapped named moves at normal cost', () => {
  const { world, variants } = fixture(); variants[0].click();
  for (const weapon of LEGACY_WEAPON_IDS) {
    const a = perform(world, weapon), source = MOVES[a.data.moveId];
    assert.equal(a.stamina, 1000 - source.cost); assert.equal(a.data.cost, source.cost);
  }
  const a = world.player;
  world.setState(a, 'idle'); world.equip(a, { weapon: 'blackKnightSword' }); a.stamina = 1000;
  world.spend(a, 20); assert.equal(a.stamina, 980);
  world.startParry(a); assert.equal(a.stamina, 970);
  world.setState(a, 'idle'); world.startMove(a, 'blackKnight.charged');
  assert.equal(a.stamina, 970 - MOVES['blackKnight.charged'].player.cost);
  assert.equal(a.data.cost, MOVES['blackKnight.charged'].player.cost);
  world.setState(a, 'idle'); a.stamina = 1000;
  const target = actor('hollow', a.x, a.z - 1, { angle: 0 });
  world.enemies = [target]; world.setState(target, 'parried', 2.6, { parriedBy: a.id });
  assert.equal(world.startAttack(a), true); assert.equal(a.state, 'critical'); assert.equal(a.stamina, 980);
});

test('Patch2 never modifies enemy executions or another world instance', () => {
  const { world, variants } = fixture(); variants[3].click();
  const plain = new CombatWorld({ weapon: 'blackKnightSword', mode: 'wave' });
  assert.equal(perform(plain).data.cost, MOVES['blackKnight.combo'].player.cost);
  for (const [type, actions] of Object.entries(ENEMY_ACTIONS)) for (const id of Object.values(actions)) {
    const enemy = actor(type, 0, 0), baseline = actor(type, 0, 0);
    assert.equal(world.startMove(enemy, id), true); assert.equal(plain.startMove(baseline, id), true);
    assert.equal(enemy.stamina, baseline.stamina);
    for (const key of ['cost', 'ar', 'duration', 'windup', 'active', 'recovery', 'playbackRate']) assert.equal(enemy.data[key], baseline.data[key], `${id}.${key}`);
    assert.deepEqual(enemy.data.windows, baseline.data.windows);
  }
});

test('Patch2 rejects empty stamina normally, keeps the existing negative floor, and charges only once', () => {
  const { world, variants } = fixture(); variants[0].click(); world.enemies = [];
  const a = world.player; a.stamina = 0;
  assert.equal(world.startMove(a, 'blackKnight.combo'), false); assert.equal(a.state, 'idle');
  a.stamina = 1000; world.spend(a, 10); assert.equal(a.stamina, 990);
  assert.equal(world.startMove(a, 'blackKnight.combo'), true);
  const spent = a.stamina; assert.equal(world.startMove(a, 'blackKnight.combo'), false); assert.equal(a.stamina, spent);
  world.setState(a, 'idle'); a.stamina = 1;
  assert.equal(world.startMove(a, 'blackKnight.combo'), true); assert.equal(a.stamina, -50);
});

test('Patch2 detaches cleanly without disturbing the existing assist and can be reattached once', () => {
  const f = fixture({ assist: true }), { world, variants, waveButtons, doc, originalMethods, remove } = f;
  assert.equal(installPatch2({ world, waveButtons, document: doc }), remove); assert.equal(waveButtons.length, 8);
  variants[0].click(); variants[0].focus(); perform(world);
  remove(); remove();
  assert.equal(waveButtons.length, 4); assert.equal(doc.getElementById('patch2-wave-panel'), undefined);
  assert.equal(doc.activeElement, waveButtons[0]);
  for (const [name, original] of Object.entries(originalMethods)) assert.equal(world[name], original);
  assert.equal(perform(world).data.cost, MOVES['blackKnight.combo'].player.cost);
  const detachAgain = installPatch2({ world, waveButtons, document: doc });
  assert.equal(waveButtons.length, 8); waveButtons[4].click();
  assert.equal(perform(world).data.cost, MOVES['blackKnight.combo'].player.cost * 2);
  detachAgain();
});

test('Patch2 disabled switch adds no buttons or combat hooks', () => {
  const { world, waveButtons, doc, originalMethods, remove } = fixture({ enabled: false });
  assert.equal(waveButtons.length, 4); assert.equal(doc.getElementById('patch2-wave-panel'), undefined);
  for (const [name, original] of Object.entries(originalMethods)) assert.equal(world[name], original);
  waveButtons[0].click(); assert.equal(perform(world).data.cost, MOVES['blackKnight.combo'].player.cost);
  remove();
});
