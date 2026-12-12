import { installPatch8_3 } from './patch8_3.js';

function getRegisteredEffect(effects, id) {
  return typeof id === 'string' && Object.hasOwn(effects, id) ? effects[id] : null;
}

function canBorrowEffect(primaryEffect, secondaryEffect) {
  return secondaryEffect &&
    secondaryEffect !== primaryEffect &&
    secondaryEffect.enabled !== false &&
    (!secondaryEffect.summonerOnly || primaryEffect.summonerOnly);
}

export function installPatch8_4(context, options = {}) {
  const random = options.random ?? Math.random;
  return installPatch8_3(context, {
    ...options,
    partEffects: {
      prepare(part, effects, candidateIds) {
        const primaryEffect = getRegisteredEffect(effects, part.effectId);
        if (!primaryEffect || primaryEffect.enabled === false) return part;

        const savedSecondaryEffect = getRegisteredEffect(effects, part.secondaryEffectId);
        if (canBorrowEffect(primaryEffect, savedSecondaryEffect)) return part;

        const eligibleEffectIds = (candidateIds ?? Object.keys(effects)).filter(id => canBorrowEffect(primaryEffect, effects[id]));
        if (!eligibleEffectIds.length) return part;
        const rolledEffectIndex = Math.min(eligibleEffectIds.length - 1, Math.floor(random() * eligibleEffectIds.length));
        return { ...part, secondaryEffectId: eligibleEffectIds[rolledEffectIndex] };
      },
      additional(part, effects) {
        const primaryEffect = getRegisteredEffect(effects, part.effectId);
        const secondaryEffect = getRegisteredEffect(effects, part.secondaryEffectId);
        return canBorrowEffect(primaryEffect, secondaryEffect) ? [secondaryEffect] : [];
      }
    }
  });
}
