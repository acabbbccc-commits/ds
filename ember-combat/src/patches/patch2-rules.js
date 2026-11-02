import { WEAPONS } from '../data/weapons.js';
import { MOVES } from '../data/moves.js';
import { PLAYER } from '../data/combat.js';
export const INITIAL_MAX_STAMINA = 140;
export const STAMINA_RECOVERY_DELAY_SECONDS = 1;
export const STUN_STAMINA_RATIO = 0.2;
export const STUN_DURATION_SECONDS = 3;
export const NAMED_WEAPON_IDS = new Set([
  'blackKnightSword',
  'balderSideSword',
  'rapier',
  'heavyKnightMace',
  'heavyKnightGreatsword',
  'silverKnightSword',
  'silverKnightSpear'
]);

export function createAttackStaminaBudget(combatant, moveId) {
  const isAssignedNamedMove = NAMED_WEAPON_IDS.has(combatant.weapon) && Object.values(WEAPONS[combatant.weapon].inputMapping).includes(moveId);
  const halfPower = combatant.weapon === 'blackKnightSword' && moveId === WEAPONS.blackKnightSword.inputMapping.light;
  return {
    actor: combatant,
    multiplier: isAssignedNamedMove && !halfPower ? 2 : 1,
    hits: MOVES[moveId]?.sequence?.length || 1,
    halfPower
  };
}

export function maximumPatch2Stamina(baseStamina, ring, enabled = true) {
  const patchBonus = enabled ? INITIAL_MAX_STAMINA - PLAYER.stamina : 0;
  const ringMultiplier = ring === 'favor' ? 1.2 : 1;
  return Math.round((baseStamina + patchBonus) * ringMultiplier);
}
