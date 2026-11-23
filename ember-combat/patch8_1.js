import { installPatch8 } from './patch8.js';

export const PATCH8_1_INVENTORY_LIMIT = 9;

const retention = Object.freeze({
  limit: PATCH8_1_INVENTORY_LIMIT,
  expiredIds: acquiredIds => acquiredIds.slice(0, Math.max(0, acquiredIds.length - PATCH8_1_INVENTORY_LIMIT))
});

export function installPatch8_1(context, options = {}) {
  return installPatch8(context, { ...options, retention });
}
