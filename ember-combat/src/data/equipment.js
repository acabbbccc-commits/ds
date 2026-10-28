// Set values are balanced for this courtyard. Havel's poise follows SPEC.
export const ARMOR_SETS = {
  knight: { label:'騎士の防具一式', price:0, defense:118, poise:21, load:35, regen:0, color:0x788080, cloth:0x333b3e, description:'最初から所持。防御と回避の釣り合いがよい中装。' },
  havel: { label:'ハベルの防具一式', price:5000, defense:240, poise:121, load:110, regen:-5, color:0x8e8b79, cloth:0x4e4b3f, description:'岩のように厚い防具。強靭121。重量対策が必要。' },
};
// Acquisition and player balance are deliberately provisional; development loadout
// access is free. Do not sell these as finalized progression items.
for(const [id,label,modelId,color] of [
  ['blackKnight','黒騎士の防具一式','blackKnight',0x343b40],['balder','バルデルの防具一式','balder',0x4c514f],
  ['heavyKnight','ヘビーナイトの防具一式','heavy',0x575d58],['silverKnight','シルバーナイトの防具一式','silver',0xaab3ad],
])ARMOR_SETS[id]={...ARMOR_SETS.knight,id,label,modelId,color,price:null,balanceStatus:'provisional',acquisition:'開発用装備選択のみ。取得方法・性能は保留。',description:'開発用。性能は騎士一式を仮使用、取得方法は未確定。'};
for(const [id,a] of Object.entries(ARMOR_SETS))Object.assign(a,{id,modelId:a.modelId||id});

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
