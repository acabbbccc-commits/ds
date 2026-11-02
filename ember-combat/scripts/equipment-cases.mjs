import {
  WEAPONS,
  SHIELDS
} from '../src/data/weapons.js';
import {
  MOVES,
  ENEMY_ACTIONS
} from '../src/data/moves.js';
import { ARMOR_SETS } from '../src/data/equipment.js';

export function equipmentCases() {
  const rows = [];
  for (const [weaponId, w] of Object.entries(WEAPONS)) {
    for (const moveId of w.moveIds) {
      const move = MOVES[moveId];
      if (!move) {
        throw new Error(`Missing ${ moveId }`);
      }
      for (const hands of move.hands) {
        for (const actor of ['player', 'enemy']) {
          for (let stage = 0; stage < (move.sequence?.length || 1); stage++) {
            rows.push({
              key: `${ actor }/${ weaponId }/${ moveId }/${ hands }/${ stage + 1 }`,
              weaponId,
              moveId,
              motionId: (move.sequence ? move.sequence[stage] : move).motionId,
              stage: stage + 1,
              hands,
              actor,
              parryable: !move.unparryable
            });
          }
        }
      }
    }
  }
  return rows;
}
export const armorCases = () => Object.keys(ARMOR_SETS).flatMap(armorId => equipmentCases().map(c => ({
  ...c,
  armorId,
  key: `${ armorId }/${ c.key }`
})));
export const shieldCases = () => Object.keys(SHIELDS).flatMap(shieldId => Object.keys(WEAPONS).map(weaponId => ({
  shieldId,
  weaponId,
  canParry: SHIELDS[shieldId].canParry
})));
export const enemyCases = () => Object.entries(ENEMY_ACTIONS).flatMap(([type, moves]) => Object.entries(moves).map(([name, moveId]) => ({
  type,
  name,
  moveId
})));

export function assertCoverage(expected, actual) {
  const keys = new Set(actual.filter(r => r.trials > 0 && r.ok).map(r => r.key));
  const missing = expected.filter(r => !keys.has(r.key));
  if (missing.length) {
    throw new Error(`${ missing.length } missing, failed or zero-trial cases: ${ missing.slice(0, 10).map(r => r.key).join(', ') }`);
  }
  return {
    expected: expected.length,
    executed: expected.length,
    missing: 0
  };
}
