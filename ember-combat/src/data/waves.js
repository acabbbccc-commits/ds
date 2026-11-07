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
  easy: group('初級', 10, 15),
  normal: group('中級', 7, 12),
  hard: group('上級', 5),
  extreme: group('最上級', 2)
});
export const WAVE_REGIONS = Object.freeze({
  heavyMace: 'sens',
  balderSword: 'sens'
});
