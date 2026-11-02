import {
  WEAPONS,
  SHIELDS,
  ENEMY_LOADOUTS
} from '../data/weapons.js';
import { ARMOR_SETS } from '../data/equipment.js';
import {
  MOVES,
  ENEMY_ACTIONS
} from '../data/moves.js';
import { MOTIONS } from '../render/motion-registry.js';
import { MODEL_REGISTRY } from '../render/equipment-models.js';
import { attackFrame } from './attack-motion.js';
import {
  EquipmentError,
  EquipmentValidationError
} from './equipment-errors.js';

function readOwnCatalogEntry(catalog, entryId) {
  return Object.hasOwn(catalog, entryId) ? catalog[entryId] : undefined;
}

function createValidationContext(weaponId, moveId, options = {}) {
  return {
    weaponId,
    moveId,
    weapon: readOwnCatalogEntry(options.weapons || WEAPONS, weaponId),
    move: readOwnCatalogEntry(options.moves || MOVES, moveId),
    ...options
  };
}

function throwEquipmentError(code, context, field, motionId, stage) {
  throw new EquipmentError(code, {
    ...context,
    field,
    motionId,
    stage
  });
}

function validateMotionReference(definition, context, motionRegistry, missingField, stage) {
  if (typeof definition.motionId !== 'string' || !definition.motionId.trim()) {
    throwEquipmentError('MOVE_MOTION_MISSING', context, missingField, definition.motionId, stage);
  }
  if (typeof readOwnCatalogEntry(motionRegistry, definition.motionId) !== 'function') {
    throwEquipmentError('MOTION_NOT_REGISTERED', context, 'MOTIONS', definition.motionId, stage);
  }
}

export function validateMove(moveId, options = {}) {
  const context = createValidationContext(options.weaponId, moveId, options);
  const move = context.move;
  if (!move) {
    throwEquipmentError('MOVE_NOT_FOUND', context, 'moveIds');
  }
  const motionRegistry = options.motions || MOTIONS;
  validateMotionReference(move, context, motionRegistry, 'motionId');
  move.sequence?.forEach((stage, index) => {
    validateMotionReference(stage, context, motionRegistry, 'sequence.motionId', index + 1);
  });
  return move;
}

export function validateWeapon(weaponId, options = {}) {
  const context = createValidationContext(weaponId, undefined, options);
  const weapon = context.weapon;
  if (!weapon) {
    throwEquipmentError('WEAPON_NOT_FOUND', context, 'weapon');
  }
  if (typeof readOwnCatalogEntry(MODEL_REGISTRY.weapon, weapon.modelId) !== 'function') {
    throwEquipmentError('EQUIPMENT_NOT_FOUND', context, 'modelId', weapon.modelId);
  }
  if (!Array.isArray(weapon.moveIds) || !weapon.moveIds.length) {
    throwEquipmentError('WEAPON_MOVESET_MISSING', context, 'moveIds');
  }
  for (const hand of weapon.hands || []) {
    if (!weapon.requiredMoves?.[hand] || !weapon.moveIds.includes(weapon.requiredMoves[hand])) {
      throwEquipmentError('WEAPON_REQUIRED_MOVE_MISSING', context, `requiredMoves.${ hand }`);
    }
  }
  if (!weapon.hands?.length) {
    throwEquipmentError('WEAPON_REQUIRED_MOVE_MISSING', context, 'hands');
  }
  for (const moveId of weapon.moveIds) {
    validateMove(moveId, {
      ...options,
      weaponId
    });
  }
  return weapon;
}

export function validateActorEquipment(actor, options = {}) {
  validateWeapon(actor.weapon, {
    ...options,
    actor
  });
  const equipmentSlots = [
    {
      id: actor.shield,
      catalog: SHIELDS,
      field: 'shield',
      modelKind: 'shield',
      source: 'src/data/weapons.js'
    },
    {
      id: actor.armorSet || 'knight',
      catalog: ARMOR_SETS,
      field: 'armorSet',
      modelKind: 'armor',
      source: 'src/data/equipment.js'
    }
  ];
  for (const slot of equipmentSlots) {
    if (!slot.catalog[slot.id]) {
      throw new EquipmentError('EQUIPMENT_NOT_FOUND', {
        ...options,
        actor,
        weaponId: actor.weapon,
        field: slot.field,
        source: slot.source
      });
    }
  }
  for (const slot of equipmentSlots) {
    const definition = slot.catalog[slot.id];
    if (typeof readOwnCatalogEntry(MODEL_REGISTRY[slot.modelKind], definition.modelId) !== 'function') {
      throw new EquipmentError('EQUIPMENT_NOT_FOUND', {
        ...options,
        actor,
        weaponId: actor.weapon,
        field: `${ slot.modelKind }.modelId`,
        motionId: definition.modelId
      });
    }
  }
  return true;
}

export function validateAllowedMove(actor, moveId, options = {}) {
  const weapon = validateWeapon(actor.weapon, {
    ...options,
    actor
  });
  const move = validateMove(moveId, {
    ...options,
    actor,
    weaponId: actor.weapon
  });
  const isEnemyExclusiveMove = !actor.player && Object.values(ENEMY_ACTIONS[actor.type] || {}).includes(moveId) && move.weaponId === actor.weapon;
  if (!weapon.moveIds.includes(moveId) && !isEnemyExclusiveMove) {
    throwEquipmentError('MOVE_NOT_ALLOWED_FOR_WEAPON', createValidationContext(actor.weapon, moveId, {
      ...options,
      actor
    }), 'moveIds');
  }
  return move;
}

export function validateExecution(actor, options = {}) {
  if (!actor.data.moveId) {
    throw new EquipmentError('MOVE_NOT_FOUND', {
      ...options,
      actor,
      weaponId: actor.weapon,
      field: 'data.moveId'
    });
  }
  validateAllowedMove(actor, actor.data.moveId, options);
  const execution = actor.data;
  const motionRegistry = options.motions || MOTIONS;
  for (const [index, stage] of [
      execution,
      ...execution.windows || []
    ].entries()) {
    const context = createValidationContext(actor.weapon, execution.moveId, {
      ...options,
      actor
    });
    validateMotionReference(stage, context, motionRegistry, 'data.motionId', index || undefined);
  }
  return true;
}

export function resolveMotion(data, time, options = {}) {
  const contactWindow = attackFrame(data, time);
  const motionFunction = readOwnCatalogEntry(options.motions || MOTIONS, contactWindow.motionId);
  if (typeof motionFunction !== 'function') {
    throw new EquipmentError(contactWindow.motionId ? 'MOTION_NOT_REGISTERED' : 'MOVE_MOTION_MISSING', {
      ...options,
      moveId: data.moveId,
      motionId: contactWindow.motionId,
      weaponId: options.actor?.weapon,
      field: 'data.motionId'
    });
  }
  return motionFunction;
}

function collectValidationErrors(errors, entries, validateEntry) {
  for (const entry of entries) {
    try {
      validateEntry(entry);
    } catch (error) {
      errors.push(error);
    }
  }
}

export function validateCatalog(options = {}) {
  const errors = [];
  const initializationOptions = {
    phase: 'initialize',
    ...options
  };
  const weapons = options.weapons || WEAPONS;
  const moves = options.moves || MOVES;
  collectValidationErrors(errors, Object.keys(weapons), weaponId => validateWeapon(weaponId, initializationOptions));
  collectValidationErrors(errors, Object.keys(moves), moveId => validateMove(moveId, initializationOptions));
  collectValidationErrors(errors, Object.entries(ENEMY_LOADOUTS), ([type, loadout]) => {
    validateActorEquipment({
      type,
      ...loadout,
      armorSet: loadout.armor
    }, initializationOptions);
  });
  collectValidationErrors(errors, Object.keys(SHIELDS), shield => {
    validateActorEquipment({
      weapon: 'sword',
      shield,
      armorSet: 'knight'
    }, initializationOptions);
  });
  collectValidationErrors(errors, Object.keys(ARMOR_SETS), armorSet => {
    validateActorEquipment({
      weapon: 'sword',
      shield: 'kite',
      armorSet
    }, initializationOptions);
  });
  if (errors.length) {
    throw new EquipmentValidationError(errors);
  }
  return {
    weapons: Object.keys(weapons).length,
    moves: Object.keys(moves).length,
    stages: Object.values(moves).reduce((stageCount, move) => stageCount + (move.sequence?.length || 1), 0),
    motions: Object.keys(options.motions || MOTIONS).length
  };
}
