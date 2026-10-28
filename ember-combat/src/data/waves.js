// Enemy order follows the strength ranking, excluding the final black knight.
export const WAVE_RANKING = Object.freeze([
  'heavyGreatsword','silverSpear','heavyMace','silverSword','silverGreatbow',
  'balderRapier','balderSword','balderCrossbow','spear','soldier','axe','torch','hollow',
]);
const group=(label,firstRank)=>Object.freeze({label,firstRank,lastRank:firstRank+4,
  types:Object.freeze(WAVE_RANKING.slice(firstRank-2,firstRank+3))});
export const WAVE_DIFFICULTIES = Object.freeze({
  easy:group('初級',10),
  normal:group('中級',7),
  hard:group('上級',5),
  extreme:group('最上級',2),
});
export const WAVE_REGIONS = Object.freeze({heavyMace:'sens',balderSword:'sens'});
