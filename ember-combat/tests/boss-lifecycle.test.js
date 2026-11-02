import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { installBoss } from '../boss.js';
import { installParryRiposteAssist } from '../src/patches/parry-riposte-assist.js';
import { createCombatFixture } from './helpers/combat.js';

test('the real boss starts through the standard wave button and survives assistance removal', async context => {
  const {world, doc, normalButtons} = createCombatFixture();
  const baseStep = world.step;
  const removeAssist = installParryRiposteAssist(world);
  context.after(removeAssist);
  const createElement = doc.createElement.bind(doc);
  doc.createElement = tag => {
    const element = createElement(tag);
    Object.defineProperty(element, 'lastChild', { get() { return this.children.at(-1); } });
    if (tag === 'canvas') element.getContext = () => ({
      createRadialGradient() { return { addColorStop() {} }; },
      fillRect() {}
    });
    return element;
  };
  doc.body = doc.root;
  doc.body.classList = { add() {}, remove() {} };
  doc.head = doc.createElement('head');
  const starts = doc.createElement('section');
  doc.root.append(doc.head, starts);
  doc.querySelector = selector => {
    if (selector === '[data-wave-difficulty="easy"]') return normalButtons[0];
    if (selector === '.start-buttons') return starts;
    assert.fail(`unexpected selector: ${selector}`);
  };
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { value: doc, configurable: true });
  context.after(() => {
    if (previousDocument) Object.defineProperty(globalThis, 'document', previousDocument);
    else delete globalThis.document;
  });
  const app = {
    world,
    mode: 'title',
    enemyPreview: { buttons: [] },
    scene: { scene: new THREE.Scene(), rigs: [], update() {}, bind() {} },
    hud: { enemyEls: new Map(), updateWave() {}, syncEnemies() {} },
    start() {
      this.mode = 'play';
      world.reset({ mode: 'wave', waveDifficulty: 'easy', weapon: 'blackKnightSword' });
    },
    home() {
      this.mode = 'title';
      world.reset();
    }
  };
  normalButtons[0].onclick = () => app.start();
  const boss = await installBoss(app, { THREE, document: doc, modelFactory: () => new THREE.Group() });
  context.after(() => boss.uninstall());
  boss.start();
  assert.equal(world.bossMode, true);
  assert.equal(world.player.maxStamina, 140);
  assert.equal(boss.snapshot().active, true);
  const bossStep = world.step;
  removeAssist();
  assert.equal(world.step, bossStep);
  world.player.stamina = 28;
  world.hitstop = 10;
  for (let tick = 0; tick < 480; tick++) world.step(1 / 120);
  assert.equal(world.player.stunRemaining, 0);
  assert.ok(Math.abs(world.player.stamina - 73) < 1e-8);
  assert.equal(boss.snapshot().active, true);
  world.hitstop = 0;
  world.step(1 / 120);
  assert.ok(world.clock > 0);
  assert.equal(world.bossMode, true);
  boss.uninstall();
  assert.equal(world.step, baseStep);
  assert.equal(Object.hasOwn(world, 'step'), false);
  assert.equal(app.mode, 'title');
});
