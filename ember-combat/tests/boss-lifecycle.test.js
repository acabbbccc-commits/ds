import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BOSS_PATTERNS, ERIS_CONFIG, installBoss } from '../boss.js';
import { createCombatFixture } from './helpers/combat.js';

async function setupBoss(context, options = {}) {
  const {world, doc, normalButtons} = createCombatFixture();
  const baseStep = world.step;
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
  const boss = await installBoss(app, { THREE, document: doc, ...options });
  context.after(() => boss.uninstall());
  return { boss, world, app, doc, baseStep };
}

test('all ten witch attacks emit distinct release audio, with thunder grouped at impact', async context => {
  const { boss, world, app } = await setupBoss(context, { modelFactory: () => new THREE.Group() });
  const counts = [5, 3, 5, 4, 3, 6, 4, 1, 1, 1];
  for (let index = 0; index < BOSS_PATTERNS.length; index++) {
    app.home();
    boss.start();
    world.resolveHit = () => {};
    boss.forcePattern(index);
    world.drainEvents();
    const heard = [];
    for (let tick = 0; tick < 120 * 5; tick++) {
      world.step(1 / 120);
      for (const event of world.drainEvents()) {
        if (event.type === 'bossAttack' || (event.type === 'swing' && event.bossPattern)) heard.push(event);
      }
      if (['breather', 'opening'].includes(boss.snapshot().stage)) break;
    }
    assert.equal(heard.length, counts[index], BOSS_PATTERNS[index].id);
    assert.ok(heard.every(event => (event.pattern || event.bossPattern) === BOSS_PATTERNS[index].id));
  }
});

test('the real boss starts through the standard wave button and restores native riposte on exit', async context => {
  const { boss, world, app, baseStep } = await setupBoss(context, { modelFactory: () => new THREE.Group() });
  boss.start();
  assert.equal(world.bossMode, true);
  assert.equal(world.player.maxStamina, 140);
  assert.equal(boss.snapshot().active, true);
  const bossStep = world.step;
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

test('Eris launches with witch2, 1500 HP and eclipse, survives retry, and switches back to Selene', async context => {
  const { boss, world, app, doc } = await setupBoss(context);
  assert.equal(doc.getElementById('boss2-mode-button'), boss.erisButton);
  assert.match(boss.erisButton.textContent, /ラスボス2モード/);
  assert.ok(app.enemyPreview.buttons.includes(boss.erisButton));
  boss.erisButton.click();
  assert.equal(boss.config, ERIS_CONFIG);
  assert.equal(world.enemies[0].hp, 1500);
  assert.equal(boss.snapshot().phase, 2);
  assert.equal(world.enemies[0].bossName, '争いの女神 エリス');
  assert.equal(doc.getElementById('boss-hud').children[0].children[0].textContent, ERIS_CONFIG.name);
  const model = app.scene.scene.getObjectByName('eris-witch2-model');
  assert.equal(model.userData.modelId, 'witch2');
  assert.equal(model.userData.displayName, ERIS_CONFIG.name);
  world.reset();
  assert.equal(boss.snapshot().mode, 'eris');
  assert.equal(boss.snapshot().phase, 2);
  app.home();
  boss.start();
  assert.equal(boss.snapshot().mode, 'selene');
  assert.equal(boss.snapshot().phase, 1);
  assert.equal(boss.snapshot().attackMultiplier, 1);
  assert.equal(app.scene.scene.getObjectByName('eris-witch2-model'), undefined);
  boss.uninstall();
  assert.equal(doc.getElementById('boss2-mode-button'), undefined);
  assert.equal(app.enemyPreview.buttons.length, 0);
});

test('Eris melee speed is double then quadruple, and AR doubles at half HP', async context => {
  const { boss, world, app } = await setupBoss(context);
  boss.start('eris');
  const enemy = world.enemies[0];
  for (const hp of [1500, 751, 750, 300]) {
    enemy.hp = hp;
    const multiplier = hp <= 750 ? 4 : 2;
    for (const index of [7, 8, 9]) {
      enemy.stamina = enemy.maxStamina;
      boss.forcePattern(index);
      world.ai(enemy, .63);
      assert.equal(enemy.state, 'attack');
      const pattern = BOSS_PATTERNS[index];
      assert.equal(enemy.data.windup, pattern.windup / multiplier);
      assert.equal(enemy.data.active, pattern.active / multiplier);
      assert.equal(enemy.data.recovery, pattern.recovery / multiplier);
      assert.equal(enemy.data.ar, pattern.ar * (hp <= 750 ? 2 : 1));
      enemy.time = enemy.data.windup + enemy.data.active * .5;
      app.scene.update(1 / 120);
      app.scene.scene.updateMatrixWorld(true);
      app.scene.scene.traverse(object => assert.ok(object.matrixWorld.elements.every(Number.isFinite)));
    }
  }
});

test('crossing half HP accelerates an in-progress Eris melee without resetting its progress', async context => {
  const { boss, world } = await setupBoss(context);
  boss.start('eris');
  const enemy = world.enemies[0];
  boss.forcePattern(7);
  world.ai(enemy, .63);
  enemy.time = .2;
  const duration = enemy.duration;
  enemy.hp = 750;
  world.ai(enemy, .001);
  assert.equal(enemy.time, .1);
  assert.equal(enemy.duration, duration / 2);
  assert.equal(enemy.data.ar, BOSS_PATTERNS[7].ar * 2);
});

test('Eris projectile velocity matches eclipse Selene and magic AR doubles at half HP', async context => {
  const { boss, world, app } = await setupBoss(context);
  const projectileSpeed = mode => {
    app.home();
    boss.start(mode);
    const enemy = world.enemies[0];
    if (mode === 'selene') enemy.hp = 750;
    boss.forcePattern(0);
    const positions = [];
    const root = app.scene.scene.getObjectByName('boss-magic');
    const add = root.add;
    root.add = function (...objects) {
      for (const object of objects) {
        const set = object.position.set.bind(object.position);
        object.position.set = (x, y, z) => {
          positions.push({ object, x, y, z });
          return set(x, y, z);
        };
      }
      return add.apply(this, objects);
    };
    world.ai(enemy, 1.01);
    root.add = add;
    const projectile = positions.find(entry => entry.y === 1)?.object;
    assert.ok(projectile);
    const before = projectile.position.clone();
    world.step(.01);
    return projectile.position.distanceTo(before) / .01;
  };
  const selene = projectileSpeed('selene');
  const eris = projectileSpeed('eris');
  assert.ok(Math.abs(eris - selene) < 1e-8);
  const hits = [];
  world.resolveHit = (source, target, data) => { if (target === world.player) hits.push(data.ar); };
  const enemy = world.enemies[0];
  for (const hp of [751, 750]) {
    enemy.hp = hp;
    boss.forcePattern(3);
    for (let i = 0; i < 264; i++) world.step(1 / 120);
    assert.ok(hits.includes(BOSS_PATTERNS[3].ar * (hp > 750 ? 1 : 2)));
  }
});

test('Eris constellation and prism emit for four times the eclipse span across other attacks and clear on parry or exit', async context => {
  const { boss, world, app } = await setupBoss(context);
  boss.start('eris');
  world.resolveHit = () => {};
  for (const [index, span] of [[3, 1.83], [6, 1.44]]) {
    boss.forcePattern(index);
    const cast = boss.snapshot().persistentCasts.at(-1);
    assert.ok(Math.abs((cast.duration - BOSS_PATTERNS[index].windup) / (span / 1.17) - 4) < 1e-8);
    for (let i = 0; i < 300; i++) world.step(1 / 120);
    const ongoing = boss.snapshot().persistentCasts.find(c => c.pattern === BOSS_PATTERNS[index].id);
    assert.ok(ongoing);
    const fired = ongoing.fired;
    boss.forcePattern(7);
    for (let i = 0; i < 120; i++) world.step(1 / 120);
    assert.ok(boss.snapshot().persistentCasts.find(c => c.pattern === BOSS_PATTERNS[index].id).fired > fired);
    world.setState(world.enemies[0], 'parried', 2.6);
    world.ai(world.enemies[0], .01);
    assert.equal(boss.snapshot().persistentCasts.length, 0);
    assert.equal(boss.snapshot().projectiles, 0);
    assert.equal(boss.snapshot().hazards, 0);
    world.setState(world.enemies[0], 'idle');
  }
  boss.forcePattern(6);
  app.home();
  assert.equal(boss.snapshot().persistentCasts.length, 0);
  assert.equal(boss.snapshot().hazards, 0);
  assert.equal(boss.snapshot().projectiles, 0);
});

test('Eris completes repeated natural attack cycles with bounded threats, including below half HP', async context => {
  const { boss, world, app } = await setupBoss(context);
  boss.start('eris');
  world.resolveHit = () => {};
  const patterns = [];
  const emit = world.emit.bind(world);
  world.emit = (event, actor, data) => {
    if (event === 'bossPattern') patterns.push(data);
    return emit(event, actor, data);
  };
  for (let i = 0; i < 120 * 90; i++) {
    if (i === 120 * 45) world.enemies[0].hp = 750;
    world.step(1 / 120);
    if (i % 60 === 0) {
      app.scene.update(.5);
      const snapshot = boss.snapshot();
      assert.ok(snapshot.persistentCasts.length <= 2);
      assert.ok(snapshot.projectiles <= boss.config.projectileLimit);
      assert.ok(snapshot.effects <= boss.config.effectLimit);
      assert.ok(Number.isFinite(world.enemies[0].duration));
    }
  }
  assert.ok(patterns.length >= 24);
  for (let i = 0; i + 7 < patterns.length; i += 8) {
    const cycle = patterns.slice(i, i + 8);
    assert.ok([3, 6].includes(cycle[0].index));
    assert.ok([3, 6].includes(cycle[3].index));
    assert.ok(cycle[6].index >= 7 && cycle[7].index >= 7);
    assert.equal(cycle[1].chainNext, true);
    assert.equal(cycle[2].followUp, true);
    assert.equal(cycle[6].chainNext, true);
    assert.equal(cycle[7].followUp, true);
  }
  assert.equal(boss.snapshot().attackMultiplier, 2);
});
