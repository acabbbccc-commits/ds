import assert from 'node:assert/strict';
import { test } from 'node:test';
import { installPatch10, NPC_TEAM_BATTLE_MODE } from '../patch10.js';
import { BATTLE_TIME_LIMIT, REINFORCEMENT_TIME } from '../npc_team_battle/battle.js';
import { CombatWorld } from '../src/combat/world.js';
import { SIMULATION_STEP_SECONDS } from '../src/core/simulation.js';

function startBattle() {
  const world = new CombatWorld();
  const app = {
    world,
    scene: { cameraRig: {} },
    hud: {},
    start() {},
    startMode: mode => world.reset({ mode }),
    home: () => world.reset({})
  };
  const { teamBattle } = installPatch10(app);
  teamBattle.start();
  return { world, teamBattle };
}

test('both NPC armies fight through reinforcements to the result with no friendly hits', () => {
  const { world, teamBattle } = startBattle();
  const battle = teamBattle.current;
  const playerHp = world.player.hp;
  assert.equal(battle.spawned, 20);
  assert.equal(battle.redAlive, 10);
  assert.equal(battle.blueAlive, 10);
  const maxSteps = Math.ceil((BATTLE_TIME_LIMIT + 1) / SIMULATION_STEP_SECONDS);
  for (let step = 0; step < maxSteps && !world.finished; step++) world.step(SIMULATION_STEP_SECONDS);
  assert.ok(world.finished);
  assert.ok(['red', 'blue', 'draw'].includes(battle.winner));
  assert.equal(battle.spawned, 40);
  assert.equal(new Set(battle.combatants.map(actor => actor.id)).size, 40);
  for (const faction of ['red', 'blue']) {
    assert.equal(battle.combatants.filter(actor => actor.faction === faction && actor.reinforcement).length, 10);
  }
  assert.equal(world.events.filter(event => event.type === 'npcTeamReinforcements').length, 1);
  const factions = new Map(battle.combatants.map(actor => [actor.id, actor.faction]));
  const hits = world.events.filter(event => event.type === 'hit');
  assert.ok(hits.some(event => !event.projectile));
  assert.ok(hits.some(event => event.projectile));
  for (const hit of hits) {
    assert.ok(factions.has(hit.from) && factions.has(hit.id));
    assert.notEqual(factions.get(hit.from), factions.get(hit.id));
  }
  assert.equal(world.player.hp, playerHp);
  assert.equal(world.souls, 0);
  world.reset({ mode: NPC_TEAM_BATTLE_MODE });
  assert.notEqual(teamBattle.current, battle);
  assert.equal(teamBattle.current.spawned, 20);
  world.reset({});
  assert.equal(teamBattle.current, null);
});

test('an early wipe calls in both reserves before ending the battle', () => {
  const { world, teamBattle } = startBattle();
  for (const enemy of world.enemies.filter(actor => actor.faction === 'red')) world.kill(enemy);
  world.step(SIMULATION_STEP_SECONDS);
  assert.ok(world.clock < REINFORCEMENT_TIME);
  assert.equal(teamBattle.current.spawned, 40);
  assert.equal(teamBattle.current.redAlive, 10);
  assert.equal(teamBattle.current.blueAlive, 20);
  assert.equal(world.finished, false);
});
