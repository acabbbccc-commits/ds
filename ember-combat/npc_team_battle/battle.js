import { createEncounterNpc } from '../npc/runtime.js';

export const NPC_TEAM_BATTLE_MODE = 'npcTeamBattle';
export const REINFORCEMENT_TIME = 12;
export const BATTLE_TIME_LIMIT = 75;

const rounds = [
  {
    red: [
      'hollow', 'soldier', 'spear', 'barrel-sentinel', 'road-deserter',
      'ash-weaver', 'kiln-herbalist', 'ridge-cartographer', 'bell-caretaker', 'pike-novice'
    ],
    blue: [
      'axe', 'torch', 'gate-mercenary', 'gilded-collector', 'ivory-proctor',
      'hollowCrossbow', 'cairn-bearer', 'bridge-hustler', 'glass-gardener', 'veil-measurer'
    ]
  },
  {
    red: [
      'blackKnight', 'anvil-foreman', 'copper-vanguard', 'bone-tinsmith', 'drain-smuggler',
      'alley-peddler', 'cobalt-apprentice', 'reed-shadow', 'pale-reliquary', 'orbital-priest'
    ],
    blue: [
      'eventide-chevalier', 'foundry-titan', 'dawn-regent', 'floodgate-sealer', 'salt-caravaner',
      'basalt-retainer', 'ironcell-artificer', 'oath-arbiter', 'frost-ornith', 'harbor-warden'
    ]
  },
  ...[
    ['balderSword', 'balderRapier', 'balderCrossbow', 'heavyMace', 'hollow',
      'cairn-bearer', 'glass-gardener', 'ridge-cartographer', 'copper-vanguard', 'torch'],
    ['silverSword', 'silverSpear', 'silverGreatbow', 'heavyGreatsword', 'soldier',
      'barrel-sentinel', 'ash-weaver', 'veil-measurer', 'pike-novice', 'axe'],
    ['hollow', 'soldier', 'hollowCrossbow', 'spear', 'axe',
      'torch', 'oath-arbiter', 'reed-shadow', 'bell-caretaker', 'silverSword']
  ].map(red => ({ red, blue: red.toReversed() }))
];

export const TEAM_SIZE = rounds.reduce((count, round) => count + round.red.length, 0);
export const TOTAL_COMBATANTS = TEAM_SIZE * 2;
export const REINFORCEMENT_ROUNDS = rounds.length - 1;

export class NpcTeamBattle {
  constructor(world) {
    this.world = world;
    this.combatants = [];
    this.reinforcementRounds = 0;
    this.nextReinforcementAt = REINFORCEMENT_TIME;
    this.winner = null;
    this.spawnFormation(0);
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

  spawnFormation(round) {
    const wave = rounds[round];
    const formation = [];
    for (let index = 0; index < wave.red.length; index++) {
      for (const [faction, ids] of Object.entries(wave)) {
        const direction = faction === 'red' ? 1 : -1;
        const row = Math.floor(index / 5);
        const x = (index % 5 - 2) * 1.9 + (row - 0.5) * 0.7 * direction + [0, 0, 0.8, -0.8, 1.5][round];
        const z = (round ? 8.65 + row * 1.48 : 5.2 + row * 2.2) * direction;
        formation.push(createEncounterNpc(this.world, ids[index], {
          x,
          z,
          angle: direction === 1 ? Math.PI : 0,
          brain: 0.3 + (index % 3) * 0.18 + row * 0.18,
          faction,
          reinforcement: round > 0,
          battleRound: round,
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
    if (this.reinforcementRounds < REINFORCEMENT_ROUNDS && (world.clock >= this.nextReinforcementAt || red === 0 || blue === 0)) {
      this.spawnFormation(++this.reinforcementRounds);
      this.nextReinforcementAt = world.clock + REINFORCEMENT_TIME;
      world.emit('npcTeamReinforcements', world.player, { round: this.reinforcementRounds, spawned: this.spawned });
      return;
    }
    if (red > 0 && blue > 0 && world.clock < BATTLE_TIME_LIMIT) return;
    this.winner = red === blue ? 'draw' : red > blue ? 'red' : 'blue';
    world.finished = true;
    world.outcome = 'npcTeamBattle';
    world.emit('victory', world.player, { teamWinner: this.winner });
  }
}
