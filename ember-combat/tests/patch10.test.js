import assert from 'node:assert/strict';
import { test } from 'node:test';
import { installPatch10, NPC_TEAM_BATTLE_MODE } from '../patch10.js';
import { installPatch10_1 } from '../patch10_1.js';
import { installPatch8_3 } from '../patch8_3.js';
import { BATTLE_TIME_LIMIT, REINFORCEMENT_ROUNDS, REINFORCEMENT_TIME } from '../npc_team_battle/battle.js';
import { NPCS } from '../npc/registry.js';
import { CombatWorld } from '../src/combat/world.js';
import { Progression } from '../src/core/progression.js';
import { SIMULATION_STEP_SECONDS } from '../src/core/simulation.js';
import { ENEMIES } from '../src/data/combat.js';

function setup({ random, progression } = {}) {
  const world = new CombatWorld({ combo: { random: () => 0 } });
  const app = {
    world,
    scene: { cameraRig: {}, rigs: [] },
    hud: { enemyEls: new Map() },
    progression,
    start() {},
    startMode: mode => world.reset({ mode }),
    home: () => world.reset({})
  };
  if (progression) installPatch8_3(app);
  const patch = installPatch10(app, { random });
  return { world, app, patch, teamBattle: patch.teamBattle };
}

function beginCombo(world) {
  const [target] = world.live();
  world.setState(target, 'parried', 2.6, { parriedBy: world.player.id });
  return world.comboState.session;
}

function playPerfectCombo(world) {
  const combo = world.comboState;
  const session = beginCombo(world);
  const { previewSeconds } = combo.config;
  for (const [index, button] of session.sequence.entries()) {
    const at = previewSeconds + session.segmentSeconds * (index + 0.5);
    combo.advanceInput(at - session.elapsed, { [button]: true });
  }
  const finisherAt = previewSeconds + session.segmentSeconds * session.sequence.length + 0.1;
  combo.advanceInput(finisherAt - session.elapsed, { light: true });
  return session;
}

function allySummons(world) {
  return world.enemies.filter(actor => actor.summonOwner === world.player && actor.hp > 0);
}

test('both NPC armies fight through reinforcements to the result with no friendly hits', () => {
  const { world, teamBattle } = setup();
  teamBattle.start();
  const battle = teamBattle.current;
  const playerHp = world.player.hp;
  assert.equal(battle.spawned, 20);
  assert.equal(battle.redAlive, 10);
  assert.equal(battle.blueAlive, 10);
  const maxSteps = Math.ceil((BATTLE_TIME_LIMIT + 1) / SIMULATION_STEP_SECONDS);
  for (let step = 0; step < maxSteps && !world.finished; step++) world.step(SIMULATION_STEP_SECONDS);
  assert.ok(world.finished);
  assert.ok(['red', 'blue', 'draw'].includes(battle.winner));
  assert.equal(battle.spawned, 100);
  assert.equal(new Set(battle.combatants.map(actor => actor.id)).size, 100);
  assert.deepEqual(new Set(battle.combatants.map(actor => actor.npcProfile?.id ?? actor.type)),
    new Set([...Object.keys(ENEMIES), ...NPCS.map(npc => npc.id)]));
  for (const faction of ['red', 'blue']) {
    for (let round = 0; round <= REINFORCEMENT_ROUNDS; round++) {
      assert.equal(battle.combatants.filter(actor => actor.faction === faction && actor.battleRound === round).length, 10);
    }
  }
  assert.deepEqual(world.events.filter(event => event.type === 'npcTeamReinforcements').map(event => event.spawned), [40, 60, 80, 100]);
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

test('early wipes call in both armies until all four reserves deploy', () => {
  const { world, teamBattle } = setup();
  teamBattle.start();
  for (const enemy of world.enemies.filter(actor => actor.faction === 'red')) world.kill(enemy);
  world.step(SIMULATION_STEP_SECONDS);
  assert.ok(world.clock < REINFORCEMENT_TIME);
  assert.equal(teamBattle.current.spawned, 40);
  assert.equal(teamBattle.current.redAlive, 10);
  assert.equal(teamBattle.current.blueAlive, 20);
  assert.equal(world.finished, false);
  for (const count of [60, 80, 100]) {
    for (const enemy of world.live().filter(actor => actor.faction === 'red')) world.kill(enemy);
    world.step(SIMULATION_STEP_SECONDS);
    assert.equal(teamBattle.current.spawned, count);
    assert.equal(world.finished, false);
  }
  for (const enemy of world.live().filter(actor => actor.faction === 'red')) world.kill(enemy);
  world.step(SIMULATION_STEP_SECONDS);
  assert.equal(teamBattle.current.winner, 'blue');
});

test('every registered enemy spawns in the selected duel and lands a live attack', () => {
  const { world, patch } = setup();
  for (const id of [...Object.keys(ENEMIES), ...NPCS.map(npc => npc.id)]) {
    patch.start(id);
    assert.equal(world.enemies.length, 1, id);
    const [enemy] = world.enemies;
    assert.equal(enemy.npcProfile?.id ?? enemy.type, id);
    assert.equal(patch.current.id, id);
    for (let step = 0; step < 15 / SIMULATION_STEP_SECONDS && !world.finished && world.player.hp === world.player.maxHp; step++) {
      world.step(SIMULATION_STEP_SECONDS);
    }
    assert.ok(world.events.some(event => event.id === enemy.id && event.type === 'attackStart'), id);
    assert.ok(world.events.some(event => event.id === world.player.id && event.from === enemy.id && event.type === 'hit'), id);
    assert.equal(world.equipmentFault, null, id);
    assert.ok([enemy.x, enemy.y, enemy.z, enemy.angle].every(Number.isFinite), id);
  }
  const last = patch.current;
  world.reset(world.options);
  assert.equal(patch.current, last);
  world.reset({});
  assert.equal(patch.current, null);
});

test('perfect Summoner combos draw from the NPC roster with no two-ally limit', () => {
  let draw = 0;
  const { world, app } = setup({ random: () => draw++ % 2 ? 0.999999 : 0 });
  installPatch10_1(app, null);
  world.reset({ playerMode: 'summoner', encounter: 'soldier-solo' });
  const [target] = world.live();
  for (let round = 0; round < 8; round++) {
    const session = playPerfectCombo(world);
    assert.ok(session.results.every(Boolean));
    assert.equal(allySummons(world).length, round + 1);
    world.comboState.finish('interrupted');
  }
  const allies = allySummons(world);
  assert.equal(new Set(allies.map(ally => ally.id)).size, 8);
  assert.equal(new Set(allies.map(ally => ally.npcProfile.id)).size, 2);
  assert.ok(allies.every(ally => NPCS.some(npc => npc.id === ally.npcProfile.id)));
  assert.ok(allies.every(ally => ally.faction === 'player' && ally.soulReward === 0));
  assert.deepEqual(world.live(), [target]);
  assert.deepEqual(world.attackTargets(allies[0]), [target]);
});

test('a newly summoned ally lets the originating combo finish', () => {
  const { world, app } = setup({ random: () => 0 });
  installPatch10_1(app, null);
  world.reset({ playerMode: 'summoner', encounter: 'soldier-solo' });
  const [target] = world.live();
  Object.assign(world.player, { x: 0, z: 2 });
  Object.assign(target, { x: 0, z: 0, hp: 1 });
  const session = playPerfectCombo(world);
  assert.equal(allySummons(world).length, 1);
  for (let step = 0; step < 5 / SIMULATION_STEP_SECONDS && world.comboState.session; step++) {
    world.step(SIMULATION_STEP_SECONDS);
  }
  const total = world.events.find(event => event.type === 'comboTotal' && event.id === target.id);
  assert.equal(total?.reason, 'complete');
  assert.equal(total.hits, session.results.length);
  assert.equal(world.outcome, 'victory');
});

test('Summoner parts strengthen a perfect rhythm summon and stay inactive in other classes', () => {
  const progression = new Progression({ getItem: () => null, setItem() {} });
  const parts = ['summon_twin_shields', 'summon_spearmen', 'summon_anchor'];
  progression.data.comboParts = {
    items: parts.map((effectId, index) => ({ id: index + 1, effectId, rhythmId: 'longShortShort', button: 'light' })),
    slots: [1, 2, 3]
  };
  const { world, app } = setup({ progression, random: () => 0 });
  installPatch10_1(app, null);

  function playRhythmCombo(playerMode, missedNote = -1) {
    world.reset({ encounter: 'soldier-solo', playerMode, progression });
    const combo = world.comboState;
    const session = beginCombo(world);
    for (const [index, note] of session.chart.notes.entries()) {
      combo.advanceInput(note.time + 0.04 - session.elapsed, index === missedNote ? {} : { [note.button]: true });
    }
    const inputEnd = session.chart.previewSeconds + session.chart.inputSeconds;
    combo.advanceInput(inputEnd + 0.01 - session.elapsed, {});
    return session;
  }

  const incomplete = playRhythmCombo('summoner', 0);
  assert.equal(incomplete.results[0], false);
  assert.equal(allySummons(world).length, 0);

  const perfect = playRhythmCombo('summoner');
  assert.ok(perfect.results.every(Boolean));
  const allies = allySummons(world);
  assert.equal(allies.length, 2);
  const spearman = NPCS.find(npc => ['copper-vanguard', 'pike-novice'].includes(npc.id));
  for (const ally of allies) {
    assert.equal(ally.npcProfile.id, spearman.id);
    assert.equal(ally.maxHp, Math.round(98 * 1.2));
    assert.equal(ally.maxPoise, Math.round(spearman.combat.poise * 1.3));
    assert.equal(ally.npcProfile.combat.ar, 85 * 1.1);
  }
  assert.equal(world.events.filter(event => event.type === 'patch8EffectActivated').length, parts.length);

  const ordinary = playRhythmCombo('normal');
  assert.ok(ordinary.results.every(Boolean));
  assert.ok(ordinary.chart.effects.every(effect => effect === null));
  assert.equal(allySummons(world).length, 0);
  assert.deepEqual(app.patch8.slots, [1, 2, 3]);

  world.reset({ mode: NPC_TEAM_BATTLE_MODE, playerMode: 'summoner', progression });
  world.emit('comboSuccess', world.player, { segments: 3 });
  assert.equal(allySummons(world).length, 0);
});
