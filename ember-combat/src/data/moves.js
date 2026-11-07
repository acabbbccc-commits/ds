import {
  WEAPONS,
  BASIC_KINDS,
  LEGACY_WEAPON_IDS,
  basicMoveId,
  ENEMY_LOADOUTS,
  SHARED_MOVE_NAMES
} from './weapons.js';
import { attackData } from './basic-moves.js';
import {
  KNIGHT_ATTACKS,
  KNIGHT_ENEMIES
} from './knights.js';
import { BLACK_KNIGHT_ATTACKS } from './black-knight.js';
export const MOVES = {};
export const ENEMY_ACTIONS = {};
export const RANGE_CHANGES = [];
export const HOLLOW_CROSSBOW_ATTACKS = {
  shot: {
    ...KNIGHT_ATTACKS.balderCrossbow.shot,
    ar: 140,
    windup: 1.1,
    recovery: 1.3,
    duration: 2.5,
    staminaDamage: 45
  },
  switchMelee: KNIGHT_ATTACKS.balderCrossbow.switchMelee
};
const enemyDefinitions = {
  hollowCrossbow: HOLLOW_CROSSBOW_ATTACKS,
  blackKnight: BLACK_KNIGHT_ATTACKS,
  ...KNIGHT_ATTACKS
};
const motionFamiliesByKnightType = {
  hollowCrossbow: 'balder',
  balderSword: 'balder',
  balderRapier: 'balder',
  balderCrossbow: 'balder',
  heavyMace: 'heavy',
  heavyGreatsword: 'heavy',
  silverSword: 'silver',
  silverSpear: 'silver',
  silverGreatbow: 'silver'
};
for (const weapon of LEGACY_WEAPON_IDS) {
  for (const kind of [
      ...BASIC_KINDS,
      ...weapon === 'spear' ? ['shieldPoke'] : []
    ]) {
    for (const twoHand of [false, true]) {
      for (const combo of [0, 1]) {
        if (kind === 'shieldPoke' && twoHand) {
          continue;
        }
        const id = basicMoveId(weapon, kind, twoHand, combo);
        const data = attackData(weapon, kind === 'shieldPoke' ? 'light' : kind, twoHand, combo);
        MOVES[id] = {
          ...data,
          id,
          label: `${ WEAPONS[weapon].label } / ${ kind } ${ combo + 1 }`,
          weaponId: weapon,
          shieldPoke: kind === 'shieldPoke',
          requiresShield: kind === 'shieldPoke',
          motionId: `basic.${ data.motion }`,
          hands: [twoHand ? 'two' : 'one'],
          profile: 'basic',
          classification: 'shared',
          source: 'src/data/basic-moves.js'
        };
      }
    }
  }
}
for (const [type, actions] of Object.entries(enemyDefinitions)) {
  ENEMY_ACTIONS[type] = {};
  const canonical = type === 'balderCrossbow' ? 'balderSword' : type === 'silverGreatbow' ? 'silverSword' : type;
  for (const [name, source] of Object.entries(actions)) {
    const shared = !!SHARED_MOVE_NAMES[canonical]?.includes(name);
    const id = `${ shared ? canonical : type }.${ name }`;
    ENEMY_ACTIONS[type][name] = id;
    if (MOVES[id]) {
      continue;
    }
    const scale = type === 'blackKnight' ? 1.24 : KNIGHT_ENEMIES[type]?.legacyScale || 1;
    const profile = canonical;
    const range = Number((source.range / scale).toFixed(4));
    const playerInput = Object.values(WEAPONS[ENEMY_LOADOUTS[type].weapon].inputMapping).includes(id);
    const motionId = motion => `${ type === 'blackKnight' ? 'blackKnight' : motionFamiliesByKnightType[type] }.${ motion }`;
    const sequence = source.sequence?.map(sequenceStep => ({
      ...sequenceStep,
      range: sequenceStep.range === undefined ? range : Number((sequenceStep.range / scale).toFixed(4)),
      motionId: motionId(sequenceStep.motion),
      trajectory: type === 'blackKnight' ? {
        interpolation: 'smooth',
        start: 1.4,
        travel: 2.85
      } : {
        interpolation: 'smooth',
        start: 1.15,
        travel: 2.3
      }
    }));
    MOVES[id] = {
      ...source,
      sequence,
      id,
      attackId: name,
      weaponId: ENEMY_LOADOUTS[type].weapon,
      enemyPlaybackRate: type === 'balderRapier' ? 0.5 : undefined,
      motionId: motionId(source.motion),
      profile,
      family: motionFamiliesByKnightType[type],
      range,
      classification: shared ? 'shared' : source.projectile ? 'ranged' : source.switchToMelee ? 'transition' : source.parryStance ? 'stance' : 'enemyOnly',
      hands: source.twoHanded ? ['two'] : ['one', 'two'],
      source: type === 'blackKnight' ? 'src/data/black-knight.js' : 'src/data/knights.js',
      trajectory: type === 'blackKnight' ? {
        interpolation: 'smooth',
        start: 1.4,
        travel: 2.85
      } : {
        interpolation: 'smooth',
        start: 1.15,
        travel: 2.3
      },
      player: {
        cost: Math.ceil(WEAPONS[ENEMY_LOADOUTS[type].weapon].cost * (source.sequence?.length || 1) * (source.twoHanded ? 1.2 : 1)),
        speedMultiplier: playerInput ? 4 : 1,
        powerMultiplier: source.twoHanded ? 1.4 : 1,
        poise: WEAPONS[ENEMY_LOADOUTS[type].weapon].poise
      }
    };
    RANGE_CHANGES.push({
      id,
      oldScale: scale,
      newScale: 1,
      oldRange: source.range,
      newRange: range,
      lunge: source.lunge,
      approach: source.approach || 0
    });
  }
}

export function instantiateMove(definition, actor) {
  const source = definition;
  const data = {
    ...source,
    moveId: source.id,
    hit: new Set(),
    swung: false
  };
  const player = actor.player;
  if (player && source.player) {
    data.cost = source.player.cost;
    data.ar = WEAPONS[actor.weapon].ar * source.player.powerMultiplier * (actor.twoHand ? 1.08 : 1);
    data.poise = source.player.poise * (actor.twoHand ? 1.5 : 1);
  }
  if (source.sequence) {
    data.windows = source.sequence.map((sequenceStep, i) => ({
      ...data,
      ...sequenceStep,
      sequence: undefined,
      windows: undefined,
      ar: player && source.player ? data.ar : sequenceStep.ar ?? source.powers?.[i] ?? source.ar,
      motionId: sequenceStep.motionId,
      poseStart: sequenceStep.start,
      windup: sequenceStep.start + sequenceStep.windup,
      hit: new Set(),
      swung: false
    }));
  }
  if ((player && source.player) || (!player && source.enemyPlaybackRate)) {
    data.playbackRate = player ? source.player.speedMultiplier || 1 : source.enemyPlaybackRate;
    for (const frame of [
        data,
        ...data.windows || []
      ]) {
      frame.playbackRate = data.playbackRate;
      for (const key of ['start', 'poseStart', 'windup', 'active', 'recovery', 'duration', 'parryOpen', 'parryClose']) {
        if (frame[key] !== undefined) {
          frame[key] /= data.playbackRate;
        }
      }
    }
  }
  return data;
}

export function enemyMoveId(type, name) {
  return ENEMY_ACTIONS[type]?.[name] ?? `${ type }.${ name }`;
}

function freezeRecursively(value) {
  if (value && typeof value === 'object') {
    Object.freeze(value);
    for (const child of Object.values(value)) {
      freezeRecursively(child);
    }
  }
  return value;
}
for (const move of Object.values(MOVES)) {
  freezeRecursively(move);
}
