import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Scene } from 'three';
import { installPatch9 } from '../patch9.js';
import { CombatWorld } from '../src/combat/world.js';
import { Progression, PROGRESS_KEY } from '../src/core/progression.js';
import { ENEMIES } from '../src/data/combat.js';

function defeat(world, actor) {
  actor.hp = 0;
  world.kill(actor);
}

function clearWave(world) {
  for (const enemy of world.live()) defeat(world, enemy);
  world.step(1 / 120);
}

function playToChoice(presentation = {}) {
  const saves = new Map();
  const progression = new Progression({
    getItem: key => saves.get(key),
    setItem: (key, value) => saves.set(key, value)
  });
  progression.earn(900);
  const world = new CombatWorld({ progression });
  const patch = installPatch9({ world, scene: { yaw: 0 }, ...presentation });
  world.reset({ mode: 'wave', progression });
  world.aiFrozen = true;
  Object.assign(world.player, { x: 0, y: 0, z: 0 });
  for (let i = 0; i < 3; i++) clearWave(world);
  return { world, patch, savedSouls: () => JSON.parse(saves.get(PROGRESS_KEY)).souls };
}

function walkIntoChoice(world, high) {
  Object.assign(world.player, { x: high ? -1.75 : 1.75, y: 0, z: 4 });
  world.step(1 / 120);
}

test('choice signs follow the rendered camera in the HUD and are removed when choosing ends', () => {
  let cameraX = 0;
  let signVisible = true;
  const scene = {
    scene: new Scene(),
    yaw: 0,
    shake: 0,
    update() { cameraX += 10; return this.shake; },
    project(choice, height) {
      assert.equal(height, 1.65);
      return { x: 100 + choice.x * 10 + cameraX, y: 120, visible: signVisible };
    }
  };
  const damageFlash = { hidden: false };
  const hudChildren = new Set();
  const hud = { append: element => hudChildren.add(element) };
  const document = {
    getElementById: id => ({ 'damage-flash': damageFlash, hud })[id],
    createElement: () => {
      const children = [];
      const element = {
        children,
        style: {},
        setAttribute() {},
        append: (...entries) => children.push(...entries),
        remove: () => hudChildren.delete(element)
      };
      return element;
    }
  };
  const { world } = playToChoice({ scene, document });
  const markers = scene.scene.getObjectByName('patch9-wave-choice');
  assert.equal(markers.children.length, 2);
  for (const portal of markers.children) {
    const [floor, ring] = portal.children;
    assert.equal(portal.children.length, 2);
    assert.ok(floor.position.y < ring.position.y);
    assert.ok(0 < floor.renderOrder);
    assert.equal(floor.material.depthWrite, false);
  }
  const [normal, high, prompt] = hudChildren;
  assert.equal(normal.children[0].textContent, 'ノーマル');
  assert.equal(high.children[0].textContent, 'ハイステークス');
  assert.equal(high.children[1].textContent, `${world.souls.toLocaleString()} SOULS を賭ける`);
  assert.equal(prompt.id, 'patch9-choice-prompt');
  assert.equal(high.hidden, true);

  scene.shake = 0.16;
  world.step(1 / 120);
  assert.equal(scene.update(), 0);
  assert.equal(high.hidden, false);
  assert.equal(high.style.left, '92.5px');
  assert.equal(high.style.top, '120px');
  assert.equal(damageFlash.hidden, true);
  scene.update();
  assert.equal(high.style.left, '102.5px');
  signVisible = false;
  scene.update();
  assert.equal(high.hidden, true);
  assert.equal(scene.scene.getObjectByName('patch9-wave-choice'), markers);
  assert.equal(hudChildren.size, 3);

  walkIntoChoice(world, false);
  assert.equal(scene.scene.getObjectByName('patch9-wave-choice'), undefined);
  assert.equal(hudChildren.size, 0);
  assert.equal(damageFlash.hidden, false);
  scene.shake = 0.13;
  assert.equal(scene.update(), 0.13);
});

test('wave three pauses all spawning until the player touches a field choice', () => {
  const { world, patch, savedSouls } = playToChoice();
  const expectedSouls = 900 + world.souls;
  assert.equal(patch.choosing, true);
  assert.equal(world.wave, 3);
  world.drainEvents();
  for (let i = 0; i < 120; i++) world.step(1 / 120);
  world.spawnWave();
  assert.equal(world.live().length, 0);
  assert.equal(world.drainEvents().some(event => event.type === 'waveStarted'), false);
  walkIntoChoice(world, false);
  assert.equal(patch.choosing, false);
  assert.equal(world.wave, 4);
  assert.equal(world.live().length, 2);
  assert.equal(savedSouls(), expectedSouls);
  for (const enemy of world.live()) assert.equal(enemy.maxHp, ENEMIES[enemy.type].hp);
  clearWave(world);
  assert.equal(world.wave, 5);
  assert.equal(patch.choosing, false);
});

test('high stakes strengthens later waves and returns twice the saved wager on victory', () => {
  const { world, patch, savedSouls } = playToChoice();
  const stake = world.souls;
  assert.ok(stake > 0);
  walkIntoChoice(world, true);
  assert.equal(patch.choosing, false);
  assert.equal(world.souls, 0);
  assert.equal(savedSouls(), 900);
  for (const enemy of world.live()) assert.equal(enemy.maxHp, ENEMIES[enemy.type].hp * 3);
  const [enemy] = world.live();
  const hp = world.player.hp;
  world.hit({ ...enemy }, world.player, { ar: 95, poise: 0, staminaDamage: 0 });
  assert.equal(hp - world.player.hp, 20);
  world.hitstop = 0;
  while (world.wave < 7) clearWave(world);
  const [knight] = world.live();
  const normalWorld = new CombatWorld({ mode: 'wave' });
  normalWorld.wave = 6;
  normalWorld.spawnWave();
  const normalKnight = normalWorld.live().find(actor => actor.type === 'blackKnight');
  assert.equal(knight.maxHp, normalKnight.maxHp * 3);
  const remainingRewards = world.souls + (knight.soulReward ?? ENEMIES[knight.type].souls);
  clearWave(world);
  assert.equal(world.outcome, 'victory');
  assert.equal(world.souls, remainingRewards + 2 * stake);
  assert.equal(savedSouls(), 900 + remainingRewards + 2 * stake);
  defeat(world, knight);
  assert.equal(savedSouls(), 900 + remainingRewards + 2 * stake);
});

test('defeat and retry clear the choice and forfeit a committed wager', () => {
  const { world, patch, savedSouls } = playToChoice();
  walkIntoChoice(world, true);
  defeat(world, world.player);
  assert.equal(world.outcome, 'defeat');
  assert.equal(savedSouls(), 900);
  world.reset();
  assert.equal(world.wave, 1);
  assert.equal(world.souls, 0);
  assert.equal(patch.choosing, false);
  for (let i = 0; i < 3; i++) clearWave(world);
  assert.equal(patch.choosing, true);
  world.reset({ progression: world.progression });
  assert.equal(patch.choosing, false);
  assert.equal(world.waveMode, false);
  assert.ok(savedSouls() > 900);
});
