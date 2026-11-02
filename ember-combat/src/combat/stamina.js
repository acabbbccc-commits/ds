import { PLAYER } from '../data/combat.js';
const BLOSSOM_RECOVERY_BONUS = 40;
const CHLORANTHY_RECOVERY_BONUS = 20;
const POISON_RECOVERY_PENALTY = 15;
const GUARD_RECOVERY_MULTIPLIER = 0.2;

export function staminaRecoveryRate(combatant) {
  const equipmentBonus = combatant.staminaRegen || 0;
  const blossomBonus = combatant.staminaBuff > 0 ? BLOSSOM_RECOVERY_BONUS : 0;
  const ringBonus = combatant.ring === 'chloranthy' ? CHLORANTHY_RECOVERY_BONUS : 0;
  const poisonPenalty = combatant.poison > 0 ? POISON_RECOVERY_PENALTY : 0;
  const loadMultiplier = combatant.load > 100 ? 0.7 : combatant.load > 50 ? 0.8 : 1;
  const guardMultiplier = combatant.guard ? GUARD_RECOVERY_MULTIPLIER : 1;
  return (PLAYER.regen + equipmentBonus + blossomBonus + ringBonus - poisonPenalty) * loadMultiplier * guardMultiplier;
}
