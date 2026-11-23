import { createNpcCombatant } from '../npc/runtime.js';
import { NPCS } from '../npc/registry.js';

export const NPC_TEAM_BATTLE_MODE = 'npcTeamBattle';
export const REINFORCEMENT_TIME = 12;
export const BATTLE_TIME_LIMIT = 75;
const BATTLE_ATTACK_POWER_SCALE = 2.5;

const teams = {
  red: {
    direction: 1,
    color: 0xc05344,
    roster: [
      'harbor-warden', 'oath-arbiter', 'pike-novice', 'barrel-sentinel', 'road-deserter',
      'ash-weaver', 'kiln-herbalist', 'ridge-cartographer', 'bell-caretaker', 'cobalt-apprentice'
    ],
    reserves: [
      'basalt-retainer', 'anvil-foreman', 'copper-vanguard', 'bone-tinsmith', 'drain-smuggler',
      'glass-gardener', 'veil-measurer', 'reed-shadow', 'pale-reliquary', 'orbital-priest'
    ]
  },
  blue: {
    direction: -1,
    color: 0x4b8ec7,
    roster: [
      'gate-mercenary', 'gilded-collector', 'ivory-proctor', 'cairn-bearer', 'bridge-hustler',
      'glass-gardener', 'veil-measurer', 'reed-shadow', 'pale-reliquary', 'orbital-priest'
    ],
    reserves: [
      'eventide-chevalier', 'foundry-titan', 'dawn-regent', 'floodgate-sealer', 'salt-caravaner',
      'ash-weaver', 'ironcell-artificer', 'ridge-cartographer', 'frost-ornith', 'cobalt-apprentice'
    ]
  }
};

const profiles = new Map(NPCS.map(profile => [profile.id, profile]));

export class NpcTeamBattle {
  constructor(world) {
    this.world = world;
    this.combatants = [];
    this.reinforcementsArrived = false;
    this.winner = null;
    this.spawnFormation(false);
  }

  get spawned() {
    return this.combatants.length;
  }

  get redAlive() {
    return this.combatants.filter(npc => npc.faction === 'red' && npc.hp > 0).length;
  }

  get blueAlive() {
    return this.combatants.filter(npc => npc.faction === 'blue' && npc.hp > 0).length;
  }

  spawnFormation(reinforcement) {
    const wave = reinforcement ? 'reserves' : 'roster';
    const formation = [];
    for (let index = 0; index < teams.red[wave].length; index++) {
      for (const [faction, team] of Object.entries(teams)) {
        const profile = profiles.get(team[wave][index]);
        const row = Math.floor(index / 5);
        const x = (index % 5 - 2) * 1.9 + (row - 0.5) * 0.7 * team.direction;
        const z = (reinforcement ? 8.65 + row * 1.48 : 5.2 + row * 2.2) * team.direction;
        formation.push(createNpcCombatant(this.world, profile, {
          x,
          z,
          angle: team.direction === 1 ? Math.PI : 0,
          brain: 0.3 + (index % 3) * 0.18 + row * 0.18,
          faction,
          reinforcement,
          npcTeamColor: team.color,
          npcAttackPowerScale: BATTLE_ATTACK_POWER_SCALE,
          soulReward: 0
        }));
      }
    }
    this.combatants.push(...formation);
  }

  update() {
    if (this.winner) return;
    const { world } = this;
    const red = this.redAlive;
    const blue = this.blueAlive;
    if (!this.reinforcementsArrived && (world.clock >= REINFORCEMENT_TIME || red === 0 || blue === 0)) {
      this.reinforcementsArrived = true;
      this.spawnFormation(true);
      world.emit('npcTeamReinforcements', world.player, { spawned: this.spawned });
      return;
    }
    if (red > 0 && blue > 0 && world.clock < BATTLE_TIME_LIMIT) return;
    this.winner = red === blue ? 'draw' : red > blue ? 'red' : 'blue';
    world.finished = true;
    world.outcome = 'npcTeamBattle';
    world.emit('victory', world.player, { teamWinner: this.winner });
  }
}
