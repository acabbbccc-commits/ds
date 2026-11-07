import { KNIGHT_ENEMIES } from '../data/knights.js';
const DEFAULT_ENEMIES = ['soldier', 'hollow'];
const ENCOUNTER_ENEMIES = {
  hollowCrossbow: ['hollowCrossbow'],
  group: ['hollow', 'soldier', 'spear'],
  hollow: ['hollow'],
  spear: ['spear'],
  torch: ['torch'],
  'soldier-solo': ['soldier']
};

export function encounterEnemyTypes(options = {}) {
  let selected = options.encounter;
  if (options.mode === 'knight') {
    selected = KNIGHT_ENEMIES[options.knightVariant] ? options.knightVariant : 'balderSword';
  }
  if (KNIGHT_ENEMIES[selected]) {
    return [selected];
  }
  if (options.mode === 'blackKnight' || options.encounter === 'blackKnight') {
    return ['blackKnight'];
  }
  const enemies = Object.hasOwn(ENCOUNTER_ENEMIES, options.encounter) ? ENCOUNTER_ENEMIES[options.encounter] : DEFAULT_ENEMIES;
  return [...enemies];
}

export function encounterSpawnPosition(enemyIndex, enemyCount) {
  const brain = 0.9 + enemyIndex * 0.7;
  if (enemyCount === 2) {
    return {
      x: enemyIndex * 3.2,
      z: -0.8 - enemyIndex * 0.7,
      brain
    };
  }
  if (enemyCount > 1) {
    return {
      x: (enemyIndex - 1) * 3.2,
      z: -3 - enemyIndex * 0.7,
      brain
    };
  }
  return {
    x: 0,
    z: -0.8,
    brain
  };
}
