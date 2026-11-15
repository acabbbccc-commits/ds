import { PLAYER_BALANCE, statusDamageScale } from '../data/combat-balance.js';
import { ENEMY_LOADOUTS } from '../data/weapons.js';
import {
  PLAYER,
  ENEMIES
} from '../data/combat.js';
import {
  ARMOR_SETS,
  equipmentStats
} from '../data/equipment.js';
import { knightRegion } from '../data/knights.js';
import { validateActorEquipment } from './equipment-validation.js';
let nextId = 0;

export function actor(type, x, z, options = {}) {
  const isPlayer = type === 'player';
  const baseStats = isPlayer ? PLAYER : ENEMIES[type];
  const loadout = ENEMY_LOADOUTS[type];
  const result = {
    id: nextId++,
    type,
    player: isPlayer,
    x,
    z,
    y: 0,
    vy: 0,
    angle: isPlayer ? Math.PI : 0,
    hp: baseStats.hp,
    maxHp: baseStats.hp,
    stamina: isPlayer ? baseStats.stamina : 95,
    maxStamina: isPlayer ? baseStats.stamina : 95,
    estusHeal: isPlayer ? PLAYER_BALANCE.estusHeal : Math.ceil(300 * statusDamageScale(type)),
    poise: baseStats.poise,
    maxPoise: baseStats.poise,
    poiseTimer: 0,
    weapon: loadout?.weapon || baseStats.weapon || 'sword',
    shield: loadout?.shield || 'kite',
    armorSet: loadout?.armor || 'knight',
    rangedModel: loadout?.rangedModel,
    hasShield: isPlayer || !!baseStats.shield,
    ranged: !!baseStats.ranged,
    load: 35,
    twoHand: false,
    state: 'idle',
    time: 0,
    duration: 0,
    data: {},
    canRiposte: baseStats.canRiposte !== false,
    regenDelay: 0,
    stunRemaining: 0,
    guard: false,
    speed: 0,
    walkPhase: 0,
    combo: 0,
    comboUntil: 0,
    brain: 0.8,
    healingUsed: false,
    bleed: 0,
    poison: 0,
    buff: 'none',
    buffTimer: 0,
    ...options
  };
  validateActorEquipment(result, { phase: 'spawn' });
  return result;
}

function applyInitialRingBonuses(player) {
  if (player.ring === 'wolf') {
    player.maxPoise += 40;
    player.poise = player.maxPoise;
  }
  if (player.ring === 'havel') {
    player.load /= 1.5;
  }
  if (player.ring === 'favor') {
    player.load /= 1.2;
    player.maxHp = Math.round(player.hp * 1.2);
    player.hp = player.maxHp;
    player.maxStamina *= 1.2;
    player.stamina = player.maxStamina;
  }
}

function fillPlayerVitals(player) {
  player.hp = player.maxHp;
  player.stamina = player.maxStamina;
  player.poise = player.maxPoise;
}

export function createPlayerForEncounter(options, progression) {
  const initialPoise = options.load > 50 ? 61 : options.load <= 25 ? 0 : 21;
  const player = actor('player', 0, 4.6, {
    weapon: options.weapon || 'sword',
    load: +(options.load ?? 35),
    shield: options.shield || 'kite',
    maxPoise: initialPoise,
    poise: initialPoise,
    ring: options.ring || 'none'
  });
  applyInitialRingBonuses(player);
  if (progression) {
    const {armor, ring} = progression.data;
    Object.assign(player, equipmentStats(progression.stats(), armor, ring), {
      armorSet: armor,
      ring
    });
    player.weaponLevels = { ...progression.data.weaponLevels };
    fillPlayerVitals(player);
  } else if (ARMOR_SETS[options.armorSet]) {
    Object.assign(player, equipmentStats({
      maxHp: PLAYER.hp,
      maxStamina: PLAYER.stamina,
      estusHeal: PLAYER_BALANCE.estusHeal
    }, options.armorSet, player.ring), { armorSet: options.armorSet });
    fillPlayerVitals(player);
  }
  return player;
}

export function applyKnightRegion(combatant, regionId) {
  const region = knightRegion(combatant.type, regionId);
  if (region) {
    combatant.hp = combatant.maxHp = region.hp;
    combatant.soulReward = region.souls;
    combatant.region = region.id;
    combatant.estusHeal = Math.ceil(300 * statusDamageScale(combatant.type, region.id));
  }
}
