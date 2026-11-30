import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CombatWorld } from '../src/combat/world.js';
import { Rig } from '../src/render/rig.js';
import { installPatch7, PATCH7_CONFIG } from '../patch7.js';
import { createCombatFixture } from './helpers/combat.js';

const frame = { move: { x: 0, y: 0 }, pressed: {}, held: {}, released: {} };
const attack = { ar: 1, poise: 0, bleed: 0, staminaDamage: 0, kind: 'light' };

function fixture(options = {}, withScene = false) {
  const world = new CombatWorld({ encounter: 'group', weapon: 'sword' });
  world.aiFrozen = true;
  Object.assign(world.player, { x: 0, y: 0, z: 0, angle: 0 });
  world.enemies.forEach((enemy, i) => Object.assign(enemy,
    { x: i * 3, y: 0, z: 3, hp: 10000, maxHp: 10000, guard: false }));
  const context = { world, mode: 'play' };
  if (withScene) {
    const root = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 90);
    camera.position.set(0, 4, -6);
    camera.lookAt(0, 1, 3);
    context.scene = {
      scene: root, camera, renderer: { render() {}, info: { render: {} } },
      rigs: [world.player, ...world.enemies].map(actor => {
        const rig = new Rig(actor);
        root.add(rig.root);
        rig.update(0, 0);
        return rig;
      }),
      update(dt) {
        for (const rig of this.rigs) rig.update(dt, world.clock);
        this.renderer.render(root, camera);
      }
    };
  }
  const patch = installPatch7(context, { random: () => 0, ...options });
  const target = world.enemies[0];
  const advance = seconds => {
    const steps = Math.round(seconds * 120);
    for (let i = 0; i < steps; i++) world.step(1 / 120, frame, 0);
  };
  const enchant = (element = 'fire') => {
    const drop = patch.spawnDrop(element, world.player);
    assert.equal(patch.collect(drop), true);
  };
  return { world, target, context, patch, advance, enchant };
}

test('each enemy drops one red or green item, including ordinary non-elemental kills', () => {
  for (const [fireChance, expected] of [[1, 'fire'], [0, 'poison']]) {
    const f = fixture({ fireChance });
    f.target.hp = 0;
    f.world.kill(f.target);
    f.world.kill(f.target);
    assert.equal(f.patch.drops.length, 1);
    assert.equal(f.patch.drops[0].element, expected);
    assert.equal(f.patch.drops[0].x, f.target.x);
    assert.equal(f.world.kills, 1);
  }
});

test('touching a drop enchants for 20 seconds, refreshes or switches, and removes it', () => {
  const f = fixture();
  const drop = f.patch.spawnDrop('fire', { x: 5, y: 0, z: 0 });
  f.advance(0.2);
  assert.equal(f.patch.enchantment, null);
  f.world.player.x = 5;
  f.advance(1 / 120);
  assert.equal(f.patch.enchantment.element, 'fire');
  assert.equal(f.patch.enchantment.remaining, 20);
  assert.equal(f.patch.drops.length, 0);
  assert.equal(f.patch.collect(drop), false);
  f.advance(3);
  f.enchant('poison');
  assert.deepEqual(f.patch.enchantment, { element: 'poison', remaining: 20 });
  f.advance(20);
  assert.equal(f.patch.enchantment, null);
});

test('fire and poison each tick for exactly 1 damage every 0.2 seconds for 20 seconds', () => {
  for (const element of ['fire', 'poison']) {
    const f = fixture();
    f.enchant(element);
    f.world.hit(f.world.player, f.target, attack);
    const initialHP = f.target.hp;
    assert.equal(f.patch.getStatus(f.target).element, element);
    f.world.drainEvents();
    f.advance(0.1);
    assert.equal(f.target.hp, initialHP);
    f.advance(0.1);
    assert.equal(f.target.hp, initialHP - 1);
    f.advance(19.8);
    const ticks = f.world.drainEvents().filter(event => event.type === 'patch7Dot');
    assert.equal(ticks.length, 100);
    assert.ok(ticks.every(event => event.damage === 1 && event.element === element));
    assert.equal(f.target.hp, initialHP - 100);
    assert.equal(f.patch.getStatus(f.target), null);
    f.advance(1);
    assert.equal(f.target.hp, initialHP - 100);
  }
});

test('DoT survives enchant expiry, ignores defense and dodge, and causes no stagger or hitstop', () => {
  const f = fixture();
  f.enchant();
  f.advance(19);
  f.world.hit(f.world.player, f.target, attack);
  f.target.defense = 99999;
  f.world.setState(f.target, 'roll', 30, { invincible: 30, dir: { x: 0, z: 0 }, distance: 0 });
  f.target.poise = 99;
  f.world.hitstop = 0;
  const hp = f.target.hp;
  f.advance(2);
  assert.equal(f.patch.enchantment, null);
  assert.equal(f.target.hp, hp - 10);
  assert.equal(f.target.state, 'roll');
  assert.equal(f.target.poise, 99);
  assert.equal(f.world.hitstop, 0);
  assert.ok(Math.abs(f.patch.getStatus(f.target).remaining - 18) < 1e-8);
});

test('repeated hits refresh duration without stacking or starving the next tick; misses and blocks do not apply', () => {
  const f = fixture();
  f.enchant();
  f.world.hit(f.world.player, f.target, attack);
  for (let i = 0; i < 20; i++) {
    f.advance(0.1);
    f.world.hit(f.world.player, f.target, attack);
  }
  assert.equal(f.world.drainEvents().filter(event => event.type === 'patch7Dot').length, 10);
  assert.equal(f.patch.getStatus(f.target).remaining, 20);
  const second = f.world.enemies[1];
  f.world.setState(second, 'roll', 1, { invincible: 1 });
  f.world.hit(f.world.player, second, attack);
  assert.equal(f.patch.getStatus(second), null);
  f.world.setState(second, 'guard');
  second.guard = true;
  second.angle = Math.atan2(f.world.player.x - second.x, f.world.player.z - second.z);
  f.world.hit(f.world.player, second, attack);
  assert.equal(f.patch.getStatus(second), null);
});

test('a different element replaces the enemy status and starts its own tick cadence', () => {
  const f = fixture();
  f.enchant('fire');
  f.world.hit(f.world.player, f.target, attack);
  f.advance(0.1);
  f.enchant('poison');
  f.world.hit(f.world.player, f.target, attack);
  f.world.drainEvents();
  f.advance(0.1);
  assert.equal(f.world.drainEvents().filter(event => event.type === 'patch7Dot').length, 0);
  f.advance(0.1);
  assert.deepEqual(f.world.drainEvents().filter(event => event.type === 'patch7Dot').map(event => event.element), ['poison']);
});

test('lethal DoT uses the existing kill path once, granting souls, relocking and dropping loot', () => {
  const f = fixture();
  f.enchant('poison');
  f.world.hit(f.world.player, f.target, attack);
  f.target.hp = 1;
  f.world.lock = f.target;
  const souls = f.world.souls;
  f.advance(1);
  assert.equal(f.target.state, 'dead');
  assert.equal(f.target.hp, 0);
  assert.equal(f.world.kills, 1);
  assert.ok(f.world.souls > souls);
  assert.notEqual(f.world.lock, f.target);
  assert.equal(f.patch.drops.length, 1);
  assert.equal(f.world.drainEvents().filter(event => event.type === 'death').length, 1);
});

test('pause freezes timers and pickups; reset and uninstall clear state and method layers', () => {
  const f = fixture();
  const originalStep = Object.getPrototypeOf(f.world).step;
  f.enchant();
  f.world.hit(f.world.player, f.target, attack);
  f.context.mode = 'pause';
  const hp = f.target.hp;
  f.advance(2);
  assert.equal(f.patch.enchantment.remaining, 20);
  assert.equal(f.target.hp, hp);
  f.context.mode = 'play';
  f.world.reset({ encounter: 'group' });
  assert.equal(f.patch.enchantment, null);
  assert.equal(f.patch.drops.length, 0);
  assert.equal(f.patch.getStatus(f.target), null);
  assert.equal(installPatch7(f.context), f.patch);
  f.patch.uninstall();
  f.patch.uninstall();
  assert.equal(f.world.step, originalStep);
  assert.equal(f.context.patch7, undefined);
});

test('the gauge updates color, time and percentage, then hides on expiry', () => {
  const { doc } = createCombatFixture();
  const world = new CombatWorld({ encounter: 'group' });
  const hud = { update() {} };
  const context = { world, hud, document: doc };
  const patch = installPatch7(context);
  patch.collect(patch.spawnDrop('poison', world.player));
  const gauge = doc.getElementById('patch7-enchantment');
  assert.equal(gauge.hidden, false);
  assert.equal(gauge.dataset.element, 'poison');
  assert.ok(gauge.textContent.includes('20.0 秒'));
  world.step(10, frame, 0);
  hud.update(0, world, null, true);
  assert.equal(gauge.children[2].attributes['aria-valuenow'], '50');
  world.step(10, frame, 0);
  hud.update(0, world, null, true);
  assert.equal(gauge.hidden, true);
  patch.uninstall();
  assert.equal(doc.getElementById('patch7-enchantment'), undefined);
});

test('DoT numbers reuse the HUD animation and have distinct elemental colors and staggered lanes', () => {
  const world = new CombatWorld({ encounter: 'group' });
  const hud = { numbers: [], event(event) {
    if (event.type === 'hit') this.numbers.push({ el: { className: 'damage-number', style: {} }, actor: world.enemies[0] });
  } };
  installPatch7({ world, hud });
  hud.event({ type: 'patch7Dot', id: world.enemies[0].id, damage: 1, element: 'fire' });
  hud.event({ type: 'patch7Dot', id: world.enemies[0].id, damage: 1, element: 'poison' });
  assert.match(hud.numbers[0].el.className, /patch7-fire/);
  assert.match(hud.numbers[1].el.className, /patch7-poison/);
  assert.notEqual(hud.numbers[0].el.style.marginLeft, hud.numbers[1].el.style.marginLeft);
});

test('imported effects switch materials safely and replace the normal death animation for both elements', () => {
  for (const element of ['fire', 'poison']) {
    const f = fixture({}, true);
    const rig = f.context.scene.rigs.find(value => value.actor === f.target);
    const bodyMaterial = rig.root.getObjectByProperty('isMesh', true).material;
    const floating = f.patch.spawnDrop(element, { x: 5, y: 0, z: 0 });
    assert.equal(floating.visual.mesh.position.y, PATCH7_CONFIG.dropHeight);
    f.enchant(element);
    f.world.hit(f.world.player, f.target, attack);
    f.context.scene.update(1 / 60);
    assert.ok(f.patch.getEffectsStats()[element]);
    f.target.hp = 1;
    f.advance(0.2);
    assert.equal(f.target.state, 'dead');
    for (let i = 0; i < 400; i++) f.context.scene.update(1 / 60);
    assert.equal(rig.root.parent, null);
    assert.equal(rig.root.getObjectByProperty('isMesh', true).material, bodyMaterial);
    f.patch.uninstall();
    for (const value of f.context.scene.rigs) value.dispose();
  }
});

test('the body stays in contact with the ground throughout a lethal poison collapse', () => {
  for (const [weapon, floorY] of [['sword', 0], ['greatsword', 1]]) {
    const f = fixture({}, true);
    const rig = f.context.scene.rigs.find(value => value.actor === f.target);
    f.world.ground = () => floorY;
    Object.assign(f.target, { weapon, y: floorY });
    f.context.scene.update(1 / 60);
    f.enchant('poison');
    f.world.hit(f.world.player, f.target, attack);
    f.target.hp = 1;
    f.advance(0.2);
    assert.equal(f.target.state, 'dead');

    const bodyBounds = new THREE.Box3();
    for (let elapsed = 0.1; elapsed <= 2.5; elapsed += 0.1) {
      f.context.scene.update(0.1);
      assert.ok(rig.root.parent);
      bodyBounds.makeEmpty();
      for (const group of rig.slots.armor.groups) bodyBounds.expandByObject(group, true);
      assert.ok(Math.abs(bodyBounds.min.y - floorY) < 0.01,
        `${weapon} at ${elapsed.toFixed(1)}s: body y=${bodyBounds.min.y}, floor y=${floorY}`);
    }
    f.patch.uninstall();
    for (const value of f.context.scene.rigs) value.dispose();
  }
});

test('combo damage displays fire and poison together without changing enchantment or rig materials', () => {
  const f = fixture({}, true);
  const rig = f.context.scene.rigs.find(value => value.actor === f.target);
  const body = rig.root.getObjectByProperty('isMesh', true);
  const original = body.material;
  const render = () => f.context.scene.update(1 / 60);
  const poisonTick = () => f.world.emit('patch7Dot', f.target, { element: 'poison', damage: 1, patch8: true });
  f.world.emit('element', f.target, { element: 'fire', patch8: true, visualOnly: true });
  poisonTick();
  render();
  let { fire, poison } = f.patch.getEffectsStats();
  assert.equal(fire.activeEmitters, 1);
  assert.equal(poison.activeEmitters, 1);
  assert.ok(fire.drawCalls > 0 && poison.drawCalls > 0);
  assert.equal(body.material, original);
  assert.equal(f.patch.getStatus(f.target), null);

  f.enchant('fire');
  f.world.hit(f.world.player, f.target, attack);
  const enchanted = body.material;
  assert.notEqual(enchanted, original);
  poisonTick();
  render();
  ({ fire, poison } = f.patch.getEffectsStats());
  assert.equal(fire.activeEmitters, 1);
  assert.equal(poison.activeEmitters, 1);
  assert.equal(body.material, enchanted);
  assert.equal(f.patch.getStatus(f.target).element, 'fire');

  for (let frame = 0; frame < 40; frame++) render();
  ({ fire, poison } = f.patch.getEffectsStats());
  assert.equal(fire.activeEmitters, 1);
  assert.equal(poison.activeEmitters, 0);
  assert.equal(poison.prepared, 0);
  f.patch.uninstall();
  assert.equal(body.material, original);
  for (const value of f.context.scene.rigs) value.dispose();
});

test('ordinary deaths keep their original rig animation', () => {
  const f = fixture({}, true);
  const rig = f.context.scene.rigs.find(value => value.actor === f.target);
  f.target.hp = 0;
  f.world.kill(f.target);
  f.target.time = 0.6;
  f.context.scene.update(1 / 60);
  assert.ok(Math.abs(rig.body.rotation.x) > 0.1);
  f.patch.uninstall();
  for (const value of f.context.scene.rigs) value.dispose();
});

test('a combo strike applies enchantment to the primary target and nearby enemies', () => {
  const f = fixture();
  const { world, target } = f;
  const nearby = world.enemies[1];
  const drop = f.patch.spawnDrop('fire', world.player);
  f.patch.collect(drop);
  world.setState(target, 'parried', 2.6, { parriedBy: world.player.id });
  const session = world.comboState.session;
  session.results = [true, false, false, null];
  session.elapsed = 3.04;
  world.step(1 / 120, { ...frame, pressed: { light: true } });
  f.advance(0.3);
  assert.equal(f.patch.getStatus(target).element, 'fire');
  assert.equal(f.patch.getStatus(nearby).element, 'fire');
  f.patch.uninstall();
});
