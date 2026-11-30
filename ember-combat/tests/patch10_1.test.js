import assert from 'node:assert/strict';
import { test } from 'node:test';
import { installPatch10_1, SUMMONER_BOSS_MODE } from '../patch10_1.js';
import { NPC_TEAM_BATTLE_MODE } from '../npc_team_battle/battle.js';
import { CombatWorld } from '../src/combat/world.js';

const STEP = 1 / 120;
const summonInput = { pressed: { summon: true }, held: {}, released: {} };

function advance(world, seconds, until = () => false) {
  for (let tick = 0; tick < Math.ceil(seconds / STEP) && !until(); tick++) world.step(STEP);
}

function fixture(options = {}) {
  const world = new CombatWorld();
  const app = { world, startMode: mode => world.reset({ ...options, mode }) };
  const summoner = installPatch10_1(app, null);
  world.reset(options);
  return { world, summoner };
}

function summons(world, caster) {
  return world.enemies.filter(actor => actor.summonOwner === caster && actor.hp > 0);
}

test('the Summoner spends stamina and calls an NPC that damages a hostile actor', () => {
  const { world } = fixture({ playerMode: 'summoner', encounter: 'soldier-solo' });
  const { player } = world;
  const [enemy] = world.live();
  const startingStamina = player.stamina;
  world.step(STEP, summonInput);
  assert.equal(player.state, 'summonerCast');
  assert.equal(startingStamina - player.stamina, 34);
  assert.equal(summons(world, player).length, 0);
  advance(world, 2, () => summons(world, player).length > 0);
  const [ally] = summons(world, player);
  assert.ok(ally);
  assert.equal(ally.faction, 'player');
  assert.deepEqual(world.live(), [enemy]);
  assert.equal(world.nearestLockTarget(), enemy);
  assert.deepEqual(world.attackTargets(ally), [enemy]);
  advance(world, 8, () => world.events.some(event => event.type === 'hit' && event.from === ally.id));
  assert.ok(world.events.some(event => event.type === 'hit' && event.from === ally.id && event.id === enemy.id));
  assert.ok(enemy.hp < enemy.maxHp);
});

test('manual summons can exceed two allies while retaining cooldown, expiration and reset', () => {
  const { world } = fixture({ playerMode: 'summoner' });
  const { player } = world;
  world.aiFrozen = true;
  world.step(STEP, summonInput);
  advance(world, 1.2);
  world.step(STEP, summonInput);
  assert.equal(summons(world, player).length, 1);
  assert.equal(player.state, 'idle');
  advance(world, 4);
  world.step(STEP, summonInput);
  advance(world, 5);
  assert.equal(summons(world, player).length, 2);
  world.step(STEP, summonInput);
  assert.equal(player.state, 'summonerCast');
  advance(world, 1.2);
  assert.equal(summons(world, player).length, 3);
  const [first] = summons(world, player);
  advance(world, 22);
  assert.ok(!world.enemies.includes(first));
  assert.equal(world.souls, 0);
  assert.equal(world.kills, 0);
  assert.equal(world.finished, false);
  world.reset({});
  assert.equal(world.player.summonerPlayer, undefined);
  assert.ok(world.enemies.every(actor => !actor.summonOwner));
});

test('interruption cancels an unfinished spell and a player without stamina cannot cast', () => {
  const { world } = fixture({ playerMode: 'summoner' });
  const { player } = world;
  world.aiFrozen = true;
  player.stamina = 32;
  world.step(STEP, summonInput);
  assert.equal(player.state, 'idle');
  assert.equal(player.summonReadyAt, 0);
  player.stamina = player.maxStamina;
  world.step(STEP, summonInput);
  assert.equal(player.state, 'summonerCast');
  advance(world, 0.2);
  world.setState(player, 'stagger', 0.25);
  advance(world, 1.5);
  assert.equal(summons(world, player).length, 0);
  assert.ok(world.events.some(event => event.type === 'summonCast'));
  assert.ok(world.events.every(event => event.type !== 'summon'));
});

test('the enemy Summoner calls a hostile NPC that damages the player and dissolves on victory', () => {
  const { world, summoner } = fixture();
  summoner.startBoss();
  const boss = summoner.boss;
  assert.equal(world.options.mode, SUMMONER_BOSS_MODE);
  assert.deepEqual(world.live(), [boss]);
  assert.equal(boss.summonerBoss, true);
  advance(world, 4, () => summons(world, boss).length > 0);
  const [enemy] = summons(world, boss);
  assert.ok(enemy);
  assert.equal(enemy.faction, 'enemy');
  assert.deepEqual(world.attackTargets(enemy), [world.player]);
  advance(world, 9, () => world.events.some(event => event.type === 'hit' && event.from === enemy.id));
  assert.ok(world.events.some(event => event.type === 'hit' && event.from === enemy.id && event.id === world.player.id));
  boss.hp = 0;
  world.kill(boss);
  assert.equal(world.outcome, 'victory');
  assert.equal(world.souls, boss.soulReward);
  assert.equal(world.kills, 1);
  assert.equal(summons(world, boss).length, 0);
  world.reset(world.options);
  assert.notEqual(summoner.boss, boss);
  assert.equal(world.live().length, 1);
});

test('the enemy Summoner can maintain more than two minions', () => {
  const { world, summoner } = fixture();
  summoner.startBoss();
  world.player.hp = world.player.maxHp = 50000;
  advance(world, 25, () => summons(world, summoner.boss).length === 3);
  assert.equal(summons(world, summoner.boss).length, 3);
});

test('summoning inputs have no effect for ordinary players or battle spectators', () => {
  const { world } = fixture();
  world.step(STEP, summonInput);
  assert.notEqual(world.player.state, 'summonerCast');
  world.reset({ mode: NPC_TEAM_BATTLE_MODE, playerMode: 'summoner' });
  assert.equal(world.player.summonerPlayer, undefined);
  world.step(STEP, summonInput);
  assert.notEqual(world.player.state, 'summonerCast');
  assert.ok(world.enemies.every(actor => !actor.summonOwner));
});

test('the player and boss can summon NPCs on opposing sides in the same match', () => {
  const { world, summoner } = fixture({ playerMode: 'summoner' });
  summoner.startBoss();
  world.step(STEP, summonInput);
  advance(world, 4, () => summons(world, summoner.boss).length > 0);
  const [ally] = summons(world, world.player);
  const [enemy] = summons(world, summoner.boss);
  assert.ok(ally && enemy);
  assert.deepEqual(world.attackTargets(ally), [summoner.boss, enemy]);
  assert.deepEqual(world.attackTargets(enemy), [world.player, ally]);
  assert.ok(world.live().includes(enemy));
  assert.ok(!world.live().includes(ally));
  assert.ok(world.attackTargets(summoner.boss).includes(ally));
});
