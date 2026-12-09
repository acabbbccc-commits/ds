import { installPatch8 } from './patch8.js';

export const PATCH8_1_INVENTORY_LIMIT = 9;

const inventoryRetention = Object.freeze({
  limit: PATCH8_1_INVENTORY_LIMIT,
  expiredIds: idsInAcquisitionOrder => {
    const excessPartCount = Math.max(0, idsInAcquisitionOrder.length - PATCH8_1_INVENTORY_LIMIT);
    return idsInAcquisitionOrder.slice(0, excessPartCount);
  }
});

export function installPatch8_1(context, options = {}) {
  return installPatch8(context, { ...options, retention: inventoryRetention });
}
