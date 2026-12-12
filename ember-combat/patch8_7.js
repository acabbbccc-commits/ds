import { installPatch8_6 } from './patch8_6.js';
import { createPatch8PartEffects } from './src/render/patch8-part-effects.js';

export function installPatch8_7(context, options = {}) {
  return installPatch8_6(context, { ...options, createPartEffects: createPatch8PartEffects });
}
