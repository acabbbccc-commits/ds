import { installPatch8_3 } from './patch8_3.js';

function effectById(effects, id) {
  return typeof id === 'string' && Object.hasOwn(effects, id) ? effects[id] : null;
}

function canBorrow(primary, secondary) {
  return secondary && secondary !== primary && secondary.enabled !== false &&
    (!secondary.summonerOnly || primary.summonerOnly);
}

export function installPatch8_4(context, options = {}) {
  const random = options.random ?? Math.random;
  return installPatch8_3(context, {
    ...options,
    partEffects: {
      prepare(part, effects) {
        const primary = effectById(effects, part.effectId);
        if (!primary || primary.enabled === false || canBorrow(primary, effectById(effects, part.secondaryEffectId))) {
          return part;
        }
        const candidates = Object.keys(effects).filter(id => canBorrow(primary, effects[id]));
        if (!candidates.length) return part;
        const index = Math.min(candidates.length - 1, Math.floor(random() * candidates.length));
        return { ...part, secondaryEffectId: candidates[index] };
      },
      additional(part, effects) {
        const primary = effectById(effects, part.effectId);
        const secondary = effectById(effects, part.secondaryEffectId);
        return canBorrow(primary, secondary) ? [secondary] : [];
      }
    }
  });
}
