export const ENEMY_HP = Object.freeze({
  hollow: 30, torch: 30, soldier: 40, hollowCrossbow: 40, spear: 40, axe: 40,
  balderSword: 150, balderRapier: 160, balderCrossbow: 140,
  heavyMace: 480, heavyGreatsword: 580,
  silverSword: 360, silverSpear: 360, silverGreatbow: 360, blackKnight: 750
});
export const REGION_HP = Object.freeze({
  balderSword: Object.freeze({ parish: ENEMY_HP.balderSword, sens: 230 }),
  balderRapier: Object.freeze({ parish: ENEMY_HP.balderRapier, sens: 230 }),
  balderCrossbow: Object.freeze({ sens: ENEMY_HP.balderCrossbow }),
  heavyMace: Object.freeze({ parish: ENEMY_HP.heavyMace, sens: 520 }),
  heavyGreatsword: Object.freeze({ painted: 580 }),
  silverSword: Object.freeze({ anor: 360 }),
  silverSpear: Object.freeze({ anor: 360 }),
  silverGreatbow: Object.freeze({ anor: 360 })
});
export const WEAPON_AR = Object.freeze({
  sword: 10, axe: 12, curved: 10, mace: 12, dagger: 8, spear: 10, greatsword: 14,
  blackKnightSword: 14, balderSideSword: 10, rapier: 8,
  heavyKnightMace: 12, heavyKnightGreatsword: 14, silverKnightSword: 10, silverKnightSpear: 10
});
export const PLAYER_BALANCE = Object.freeze({

  maxHp: 120, hpPerLevel: 10, estusHeal: 60, estusPerLevel: 6,
  havelHpBonus: 150,
  bossHp: 500, elementalBonus: 2
});
export const REFERENCE_ATTACK_SCALE = 10 / 95;
export const PLAYER_HP_SCALE = PLAYER_BALANCE.maxHp / 594;

export const REFERENCE_WEAPON_AR = Object.freeze({"sword": 95, "axe": 110, "curved": 88, "mace": 105, "dagger": 67, "spear": 95, "greatsword": 130, "blackKnightSword": 130, "balderSideSword": 95, "rapier": 67, "heavyKnightMace": 105, "heavyKnightGreatsword": 130, "silverKnightSword": 95, "silverKnightSpear": 95});
export const REFERENCE_ENEMY_HP = Object.freeze({"balderSword": 129, "balderRapier": 151, "balderCrossbow": 134, "heavyMace": 372, "heavyGreatsword": 686, "silverSword": 464, "silverSpear": 464, "silverGreatbow": 464, "blackKnight": 710, "hollow": 69, "soldier": 85, "hollowCrossbow": 85, "spear": 85, "axe": 85, "torch": 69});
export const REFERENCE_REGION_HP = Object.freeze({"balderSword": {"parish": 129, "sens": 380}, "balderRapier": {"parish": 151, "sens": 380}, "balderCrossbow": {"sens": 134}, "heavyMace": {"parish": 372, "sens": 620}, "heavyGreatsword": {"painted": 686}, "silverSword": {"anor": 464}, "silverSpear": {"anor": 464}, "silverGreatbow": {"anor": 464}, "blackKnight": {}, "hollow": {}, "soldier": {}, "hollowCrossbow": {}, "spear": {}, "axe": {}, "torch": {}});

export function statusDamageScale(type, region, isFinalBoss = false) {
  if (type === 'player') return PLAYER_HP_SCALE;
  if (isFinalBoss) return PLAYER_BALANCE.bossHp / 1500;
  return (REGION_HP[type]?.[region] || ENEMY_HP[type]) / (REFERENCE_REGION_HP[type]?.[region] || REFERENCE_ENEMY_HP[type]);
}

export function normalizeEnemyMultiplier(value) {
  return Number.isFinite(value) ? Math.min(10, Math.max(0.1, value)) : 1;
}

export function incomingAttackPower(attacker, ar, critical = false) {
  const power = Number.isFinite(ar) ? Math.max(0, ar) : 0;
  if (!attacker.player) return power * REFERENCE_ATTACK_SCALE * (attacker.enemyAttackMultiplier ?? 1);
  return attacker.witchPlayer && !critical ? power * REFERENCE_ATTACK_SCALE : power;
}

export function positiveDamage(amount) {
  return amount > 0 ? Math.max(1, Math.round(amount)) : 0;
}
