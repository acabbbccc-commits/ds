export const WAVE_RANKING = Object.freeze([
  'heavyGreatsword',
  'silverSpear',
  'heavyMace',
  'silverSword',
  'silverGreatbow',
  'balderRapier',
  'balderSword',
  'balderCrossbow',
  'spear',
  'soldier',
  'hollowCrossbow',
  'axe',
  'torch',
  'hollow'
]);
const group = (label, firstRank, lastRank = firstRank + 4) => Object.freeze({
  label,
  firstRank,
  lastRank,
  types: Object.freeze(WAVE_RANKING.slice(firstRank - 2, lastRank - 1))
});
export const WAVE_DIFFICULTIES = Object.freeze({
  easy: group('Lv.1', 10, 15),
  normal: group('Lv.2', 7, 12),
  hard: group('Lv.3', 5),
  extreme: group('Lv.4', 2)
});
export const WAVE_ARCHERS = Object.freeze({
  easy: 'hollowCrossbow',
  normal: 'balderCrossbow',
  hard: 'silverGreatbow',
  extreme: 'silverGreatbow'
});
export const WAVE_REGIONS = Object.freeze({
  heavyMace: 'sens',
  balderSword: 'sens'
});

export const waveStage = value => Number.isInteger(value) && value >= 1 && value <= 5 ? value : 1;
export const waveLabel = (difficulty, stage) => `${ WAVE_DIFFICULTIES[difficulty].label }-${ waveStage(stage) }`;
export const waveCounts = stage => {
  const level = waveStage(stage);
  return [level, level, level + 1, level + 1, level + 2, level + 2, level === 5 ? 4 : level >= 3 ? 2 : 1];
};
export function waveEnemyTypes(difficulty, stage, index, random = Math.random) {
  const level = waveStage(stage);
  const count = waveCounts(level)[index];
  const archer = WAVE_ARCHERS[difficulty];
  if (index === 6) {
    return level === 5 ? ['blackKnight', 'blackKnight', 'blackKnight', archer] : Array(count).fill('blackKnight');
  }
  const types = [];
  const archers = level >= 3 ? 1 + Math.floor(random() * 2) : 0;
  const pool = WAVE_DIFFICULTIES[difficulty].types.filter(type => !archers || type !== archer);
  let available = [...pool];
  while (types.length < count - archers) {
    if (!available.length) available = [...pool];
    types.push(available.splice(Math.floor(random() * available.length), 1)[0]);
  }
  return types.concat(Array(archers).fill(archer));
}
