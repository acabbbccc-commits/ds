// Set values are balanced for this courtyard. Havel's poise follows SPEC.
export const ARMOR_SETS = {
  knight: { label:'騎士の防具一式', price:0, defense:118, poise:21, load:35, regen:0, color:0x788080, cloth:0x333b3e, description:'最初から所持。防御と回避の釣り合いがよい中装。' },
  havel: { label:'ハベルの防具一式', price:5000, defense:240, poise:121, load:110, regen:-5, color:0x8e8b79, cloth:0x4e4b3f, description:'岩のように厚い防具。強靭121。重量対策が必要。' },
};

export const RINGS = {
  none: { label:'指輪なし', description:'指輪を外す。' },
  ninja: { label:'暗い木目の指輪', description:'軽装時の回避がニンジャフリップに変化。無敵13f。' },
  chloranthy: { label:'クロランシーの指輪', description:'ST回復 +20/秒。' },
  wolf: { label:'狼の指輪', description:'強靭 +40。' },
  hornet: { label:'雀蜂の指輪', description:'致命攻撃の攻撃力 ×1.3。' },
  havel: { label:'ハベルの指輪', description:'最大装備重量 ×1.5。' },
  favor: { label:'寵愛と加護の指輪', description:'最大HP・最大ST・最大装備重量 ×1.2。' },
};

export function equipmentStats(base, armorId='knight', ring='none') {
  const armor=Object.hasOwn(ARMOR_SETS,armorId)?ARMOR_SETS[armorId]:ARMOR_SETS.knight;
  return { ...base, maxHp:Math.round(base.maxHp*(ring==='favor'?1.2:1)), maxStamina:Math.round(base.maxStamina*(ring==='favor'?1.2:1)),
    defense:armor.defense, maxPoise:armor.poise+(ring==='wolf'?40:0),
    load:armor.load/(ring==='havel'?1.5:ring==='favor'?1.2:1), staminaRegen:armor.regen };
}
