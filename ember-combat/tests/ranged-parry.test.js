import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CombatWorld } from '../src/combat/world.js';
import { PARRY } from '../src/data/combat.js';
import { RangedParryDisplay } from '../src/ui/ranged-parry.js';
import { RangedParryPreview } from '../src/ui/ranged-parry-preview.js';
import { createCombatFixture } from './helpers/combat.js';

const arrow = { projectile: true, ar: 100, staminaDamage: 20, poise: 10, kind: 'light' };
function parry(world, data = arrow, attacker = world.enemies[0]) {
  world.setState(world.player, 'parry', 1, {});
  world.player.time = PARRY.start;
  return world.hit(attacker, world.player, data);
}

test('native ranged parries refill stamina, cap at ten stages and refresh three seconds of protection', () => {
  const world = new CombatWorld({ encounter: 'silverGreatbow', combo: false });
  const base = world.player.maxStamina;
  const hp = world.player.hp;
  for (let index = 1; index <= 12; index++) {
    world.clock++;
    world.player.stamina = base / 2;
    assert.equal(parry(world), true);
    assert.equal(world.rangedParryState.stages, Math.min(index, 10));
    assert.equal(world.player.maxStamina, base * 1.1 ** Math.min(index, 10));
    assert.equal(world.player.stamina, world.player.maxStamina);
    assert.equal(world.rangedParryState.invulnerableUntil, world.clock + 3);
    assert.notEqual(world.enemies[0].state, 'parried');
  }
  assert.equal(world.player.hp, hp);
  assert.equal(world.drainEvents().filter(event => event.type === 'parry' && event.ranged).length, 12);
  world.setState(world.player, 'idle');
  world.clock = world.rangedParryState.invulnerableUntil - 0.001;
  assert.equal(world.hit(world.enemies[0], world.player, arrow), false);
  world.clock += 0.001;
  assert.equal(world.invulnerable(world.player), false);
  assert.equal(world.hit(world.enemies[0], world.player, arrow), true);
});

test('ranged bonuses survive armor changes without compounding and reset per world', () => {
  const world = new CombatWorld();
  const other = new CombatWorld();
  parry(world);
  const maximum = world.player.maxStamina;
  world.player.stamina = maximum - 1;
  for (const armorSet of ['blackKnight', 'knight', 'blackKnight']) {
    assert.equal(world.equip(world.player, { armorSet }), true);
    assert.equal(world.player.maxStamina, maximum);
    assert.equal(world.player.stamina, maximum - 1);
  }
  assert.equal(other.rangedParryState.stages, 0);
  world.reset();
  assert.equal(world.rangedParryState.stages, 0);
  assert.equal(world.rangedParryState.invulnerableUntil, 0);
  assert.equal(world.player.maxStamina, other.player.maxStamina);
});

test('only the open parry interval grants ranged bonuses, with boss magic and melee exceptions', () => {
  const world = new CombatWorld({ combo: false });
  for (const time of [PARRY.start - 0.001, PARRY.end]) {
    world.reset();
    world.setState(world.player, 'parry', 1, {});
    world.player.time = time;
    world.hit(world.enemies[0], world.player, arrow);
    assert.equal(world.rangedParryState.stages, 0);
  }
  world.reset();
  const boss = world.enemies[0];
  boss.isFinalBoss = true;
  assert.equal(parry(world, { ...arrow, projectile: false, kind: 'magic', damageType: 'magic' }, boss), true);
  assert.equal(world.rangedParryState.stages, 1);
  boss.data = { kind: 'magicMelee' };
  assert.equal(world.invulnerable(world.player, boss), false);
  assert.equal(world.invulnerable(world.player), true);
  world.reset();
  parry(world, { ...arrow, projectile: false });
  assert.equal(world.rangedParryState.stages, 0);
  assert.equal(world.enemies[0].state, 'parried');
});

test('native HUD predicts arrows, respects settings and hides expired or inactive protection', () => {
  const { world, doc } = createCombatFixture();
  const display = new RangedParryDisplay(doc);
  world.player.x = world.player.z = world.player.y = 0;
  world.projectiles = [{ owner: world.enemies[0], x: 0, y: 1, z: 1.38, vx: 0, vz: -10, life: 2, age: 0 }];
  assert.equal(display.update(world, null, true, true).phase, 'ready');
  assert.equal(display.update(world, null, true, false), null);
  display.testPlayer = world.player;
  assert.ok(display.update(world, null, true, false));
  world.player.twoHand = true;
  assert.equal(display.update(world, null, true, true), null);
  world.player.twoHand = false;
  parry(world);
  display.update(world, null, true, true);
  assert.equal(display.gauge.gauge.hidden, false);
  assert.equal(display.gauge.invulnerabilityMeter.attributes['aria-valuenow'], '3.00');
  display.update(world, null, false, true);
  assert.equal(display.gauge.gauge.hidden, true);
  world.clock += 3;
  display.update(world, null, true, true);
  assert.equal(display.gauge.gauge.hidden, true);
  world.reset();
  assert.equal(display.update(world, null, true, false), null);
});

test('title preview and test button use native worlds and restore saved encounter settings', () => {
  const { world, doc } = createCombatFixture();
  const title = doc.createElement('section');
  title.id = 'title-screen';
  const starts = doc.createElement('div');
  title.append(starts);
  title.querySelector = () => starts;
  doc.root.append(title);
  const context = {
    world, mode: 'title', settings: { encounter: 'soldier', shield: 'tower' },
    hud: { rangedParry: new RangedParryDisplay(doc) }, enemyPreview: { buttons: [] },
    scene: { world, bind(value) { this.world = value; } },
    start() { world.reset(this.settings); this.mode = 'play'; }
  };
  const preview = new RangedParryPreview(context, doc);
  preview.update(true);
  assert.notEqual(context.scene.world, world);
  assert.equal(context.scene.world.enemies[0].type, 'silverGreatbow');
  const button = doc.getElementById('ranged-test-button');
  assert.ok(context.enemyPreview.buttons.includes(button));
  button.click();
  preview.update(false);
  assert.equal(context.scene.world, world);
  assert.equal(world.enemies[0].type, 'silverGreatbow');
  assert.equal(world.player.shield, 'kite');
  assert.equal(world.lock, world.enemies[0]);
  assert.equal(context.hud.rangedParry.testPlayer, world.player);
  assert.deepEqual(context.settings, { encounter: 'soldier', shield: 'tower' });
});

test('stamina HUD shows the earned segments and clears expansion on a new encounter', () => {
  const { world, doc } = createCombatFixture();
  const bar = doc.createElement('div');
  const fill = doc.createElement('i');
  fill.id = 'stamina-fill';
  fill.parentElement = bar;
  const meta = doc.createElement('div');
  meta.classList = { contains: name => name === 'vital-meta' };
  meta.insertBefore = element => meta.append(element);
  bar.nextElementSibling = meta;
  const classes = new Set();
  const properties = new Map();
  bar.classList = { toggle(name, on) { if (on) classes.add(name); else classes.delete(name); } };
  bar.style.setProperty = (name, value) => properties.set(name, value);
  bar.append(fill);
  doc.root.append(bar, meta);
  const display = new RangedParryDisplay(doc);
  const segments = bar.children[1];
  segments.replaceChildren = (...children) => { segments.children = children; };
  for (let index = 0; index < 10; index++) parry(world);
  display.update(world, null, true, true);
  assert.equal(meta.children[0].textContent, 'ST +10段');
  assert.equal(segments.children.length, 10);
  assert.equal(properties.get('--stamina-progress'), '1');
  assert.ok(classes.has('stamina-expanded'));
  assert.equal(segments.children.at(-1).style.right, '0%');
  world.reset();
  display.update(world, null, true, true);
  assert.equal(meta.children[0].hidden, true);
  assert.equal(segments.children.length, 0);
  assert.equal(classes.has('stamina-expanded'), false);
});
