import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CombatWorld, actor } from '../src/combat/world.js';
import { ENEMIES, PLAYER } from '../src/data/combat.js';
import { KNIGHT_ENEMIES } from '../src/data/knights.js';
import { BLACK_KNIGHT_ATTACKS } from '../src/data/black-knight.js';
import { equipmentStats } from '../src/data/equipment.js';
import { weaponAttack } from '../src/data/weapon-upgrades.js';
import { Progression } from '../src/core/progression.js';
import { advanceActorStatus } from '../src/combat/actor-status.js';
import { BOSS_CONFIG, ERIS_CONFIG } from '../src/data/witch.js';

test('the native specification is present before any world or UI is constructed', () => {
  assert.equal(PLAYER.hp, 120);
  assert.equal(ENEMIES.blackKnight.hp, 750);
  assert.deepEqual(KNIGHT_ENEMIES.balderSword.regions.map(r => r.hp), [150, 230]);
  assert.equal(BOSS_CONFIG.hp, 500);
  assert.equal(ERIS_CONFIG.hp, 500);
  assert.equal(Object.hasOwn(PLAYER, 'defense'), false);
  for (const spec of Object.values(ENEMIES)) assert.equal(Object.hasOwn(spec, 'defense'), false);
});

test('all Balder loadouts have distinctly higher durability and attack damage than hollows', () => {
  const hollowMaxHp = Math.max(...['hollow', 'torch', 'soldier', 'hollowCrossbow', 'spear', 'axe'].map(type => ENEMIES[type].hp));
  for (const type of ['balderSword', 'balderRapier', 'balderCrossbow']) {
    for (const region of KNIGHT_ENEMIES[type].regions) {
      const { enemies: [enemy] } = new CombatWorld({ encounter: type, knightRegion: region.id });
      assert.ok(enemy.maxHp >= hollowMaxHp * 3, type);
      assert.ok(enemy.poise >= 36, type);
    }
  }

  function hitDamage(type, kind = 'light') {
    const world = new CombatWorld({ encounter: type });
    const enemy = world.enemies[0];
    assert.ok(world.startAttack(enemy, kind), type);
    const { player } = world;
    const hp = player.hp;
    world.hit(enemy, player, enemy.data);
    return hp - player.hp;
  }

  const hollowHeavy = hitDamage('axe', 'heavy');
  assert.ok(hitDamage('balderSword') > hollowHeavy);
  assert.ok(hitDamage('balderRapier') > hollowHeavy);
  assert.ok(hitDamage('balderCrossbow') >= hitDamage('hollowCrossbow') * 1.7);
});

test('armor HP and favor apply once, preserve damage ratio, and survive repeated switches', () => {
  const progress = new Progression();
  progress.equip('knight', 'favor');
  const world = new CombatWorld({ progression: progress });
  world.player.hp = world.player.maxHp / 2;
  assert.equal(equipmentStats(progress.stats(), 'havel', 'favor').maxHp, 324);
  for (let i = 0; i < 3; i++) {
    world.equip(world.player, { armorSet: 'havel' });
    assert.equal(world.player.maxHp, 324);
    assert.equal(world.player.hp, 162);
    world.equip(world.player, { armorSet: 'knight' });
    assert.equal(world.player.maxHp, 144);
    assert.equal(world.player.hp, 72);
  }
  assert.equal(Object.hasOwn(world.player, 'defense'), false);
});

test('fractional weapon AR is shared by the world and every upgrade level', () => {
  const world = new CombatWorld({ weapon: 'axe' });
  world.player.weaponLevels = { axe: 3 };
  assert.equal(world.weaponAR(world.player), 14.4);
  assert.equal(weaponAttack('axe', 3), 14.4);
  assert.equal(weaponAttack('axe', 0), 12);
  assert.equal(weaponAttack('axe', 99), 51.6);
});

test('no-defense hits preserve guard, vulnerability, attributes and torch event identity', () => {
  const world = new CombatWorld({ encounter: 'torch' });
  const source = world.enemies[0];
  Object.assign(source, { x: 0, z: 0, angle: 0 });
  Object.assign(world.player, { x: 0, z: 1, angle: Math.PI, defense: 9999 });
  world.events = [];
  world.hit(source, world.player, { ar: 95, poise: 0, bleed: 0 });
  assert.equal(world.player.hp, 110);
  const hit = world.events.find(e => e.type === 'hit');
  assert.equal(hit.actorType, 'torch');
  assert.equal(hit.weapon, source.weapon);
  assert.ok(world.events.some(e => e.type === 'element' && e.element === 'fire' && e.visualOnly));
  world.player.guard = true;
  world.hit(source, world.player, { ar: 95, poise: 0, staminaDamage: 10 });
  assert.equal(world.player.hp, 110);
  world.player.guard = false;
  world.setState(world.player, 'guardbreak', 1.2);
  world.hit(source, world.player, { ar: 95, poise: 0, bleed: 0 });
  assert.equal(world.player.hp, 96);
  world.setState(source, 'idle');
  world.player.buff = 'magic';
  source.hp = source.maxHp = 100;
  world.hit(world.player, source, { ar: 10, poise: 0, bleed: 0 });
  assert.equal(source.hp, 88);
});

test('poison, enemy healing and boss scaling retain the previous patch balance', () => {
  const world = new CombatWorld({ mode: 'knight', knightVariant: 'heavyMace', knightRegion: 'sens' });
  const enemy = world.enemies[0];
  assert.equal(enemy.estusHeal, 252);
  world.player.poison = 45;
  advanceActorStatus(world, world.player, 1);
  assert.ok(Math.abs(world.player.hp - (120 - 3 * 120 / 594)) < 1e-9);
  enemy.poison = 45;
  advanceActorStatus(world, enemy, 1);
  assert.ok(Math.abs(enemy.hp - (520 - 3 * 520 / 620)) < 1e-9);
  const boss = actor('hollow', 0, 0, { hp: 500, maxHp: 500, isFinalBoss: true, poison: 45 });
  advanceActorStatus(world, boss, 1);
  assert.equal(boss.hp, 499);
  assert.ok(Math.abs(BLACK_KNIGHT_ATTACKS.combo.ar - 516.4718132000417) < 1e-9);
});

test('native critical AR is not converted twice for the witch player', () => {
  const world = new CombatWorld();
  const target = world.enemies[0];
  world.player.witchPlayer = true;
  target.hp = target.maxHp = 1000;
  world.hit(world.player, target, { ar: 107.5, poise: 0, bleed: 0 }, true);
  assert.equal(target.hp, 892);
  world.setState(target, 'idle');
  world.hit(world.player, target, { ar: 320, poise: 0, bleed: 0 });
  assert.equal(target.hp, 858);
});
