export const WEAPONS = {
  sword: { label: 'ロングソード', en: 'LONGSWORD', ar: 95, poise: 20, cost: 20, range: 2.05, windup: .24, active: .17, recovery: .38, motion: 'slash', critical: 100 },
  axe: { label: 'バトルアクス', en: 'BATTLE AXE', ar: 110, poise: 35, cost: 26, range: 1.85, windup: .34, active: .16, recovery: .50, motion: 'overhead', critical: 100 },
  curved: { label: 'シミター', en: 'SCIMITAR', ar: 88, poise: 20, cost: 17, range: 1.9, windup: .18, active: .15, recovery: .31, motion: 'slash', critical: 100, bleed: 22 },
  mace: { label: 'メイス', en: 'MACE', ar: 105, poise: 35, cost: 25, range: 1.75, windup: .32, active: .15, recovery: .52, motion: 'overhead', critical: 100 },
  dagger: { label: 'ダガー', en: 'DAGGER', ar: 67, poise: 5, cost: 12, range: 1.45, windup: .13, active: .12, recovery: .26, motion: 'thrust', critical: 147 },
  spear: { label: 'スピア', en: 'SPEAR', ar: 95, poise: 20, cost: 22, range: 3.05, windup: .28, active: .18, recovery: .41, motion: 'thrust', critical: 100 },
  greatsword: { label: 'ツヴァイヘンダー', en: 'ZWEIHANDER', ar: 130, poise: 50, cost: 35, range: 2.8, windup: .46, active: .24, recovery: .65, motion: 'slash', critical: 100 },
};
export const SHIELDS = {
  kite: { label: 'カイトシールド', cut: 1, stability: 56 },
  cracked: { label: 'ヒビ割れた円盾', cut: .65, stability: 40 },
  tower: { label: '塔の大盾', cut: 1, stability: 82, noParry: true },
};

// Enemy powers remain in their action definitions. These are provisional player
// balance values, authored from the existing category, exposed by the QA loadout.
const sharedWeapons = {
  blackKnightSword:['黒騎士の剣','BLACK KNIGHT SWORD','greatsword','blackKnight',2.18],
  balderSideSword:['バルデルの貫通直剣','BALDER SIDE SWORD','sword','balderSword',1.43],
  rapier:['レイピア','RAPIER','dagger','balderRapier',1.41],
  heavyKnightMace:['ヘビーナイトのメイス','HEAVY KNIGHT MACE','mace','heavyMace',1.35],
  heavyKnightGreatsword:['ヘビーナイトの大剣','HEAVY KNIGHT GREATSWORD','greatsword','heavyGreatsword',1.90],
  silverKnightSword:['シルバーナイトの直剣','SILVER KNIGHT SWORD','sword','silverSword',1.51],
  silverKnightSpear:['シルバーナイトの槍','SILVER KNIGHT SPEAR','spear','silverSpear',2.77],
};
export const LEGACY_WEAPON_IDS=Object.freeze(Object.keys(WEAPONS));
export const BASIC_KINDS=Object.freeze(['light','heavy','running','jump','retreat']);
export const basicMoveId=(weapon,kind,twoHand=false,combo=0)=>`${weapon}.${twoHand?'two':'one'}.${kind}.${combo}`;
for(const [id,w] of Object.entries(WEAPONS))Object.assign(w,{
  id,category:id,modelId:id,poseProfile:'basic',classification:'melee',grip:{main:[0,0,0],offhand:[0,0,.09]},
  hands:['one','two'],moveIds:[...BASIC_KINDS.flatMap(kind=>[false,true].flatMap(two=>[0,1].map(combo=>basicMoveId(id,kind,two,combo)))),...(id==='spear'?[0,1].map(combo=>basicMoveId(id,'shieldPoke',false,combo)):[])],
  requiredMoves:{one:basicMoveId(id,'light'),two:basicMoveId(id,'light',true)},inputMapping:'legacy',
});
export const ENEMY_LOADOUTS={
  blackKnight:{weapon:'blackKnightSword',shield:'blackKnightShield',armor:'blackKnight'},
  balderSword:{weapon:'balderSideSword',shield:'balderShield',armor:'balder'},
  balderRapier:{weapon:'rapier',shield:'buckler',armor:'balder'},
  balderCrossbow:{weapon:'balderSideSword',shield:'balderShield',armor:'balder',rangedModel:'crossbow'},
  heavyMace:{weapon:'heavyKnightMace',shield:'heavyTower',armor:'heavyKnight'},
  heavyGreatsword:{weapon:'heavyKnightGreatsword',shield:'heavyTower',armor:'heavyKnight'},
  silverSword:{weapon:'silverKnightSword',shield:'silverKnightShield',armor:'silverKnight'},
  silverSpear:{weapon:'silverKnightSpear',shield:'silverKnightShield',armor:'silverKnight'},
  silverGreatbow:{weapon:'silverKnightSword',shield:'silverKnightShield',armor:'silverKnight',rangedModel:'greatbow'},
};
export const SHARED_MOVE_NAMES={
  blackKnight:['combo','pound','golf','stab','charged','running'],
  balderSword:['thrust','doubleThrust','heavySlash','doubleSlash','tripleSlash'],
  balderRapier:['quickThrust','doubleThrust'],heavyMace:['swing','doubleSwing','slam','charge'],
  heavyGreatsword:['swing','doubleSwing','slam','charge'],silverSword:['thrust','rightSlash','runningSlash','tripleSlash'],
  silverSpear:['lunge','triplePoke','spin','spinThrust','slowSpin'],
};
export const ATTACK_HOLD_SECONDS=.35;
const playerInputs={
  blackKnight:{light:'combo',lightHold:'pound',heavy:'golf',heavyHold:'stab'},
  balderSword:{light:'thrust',lightHold:'doubleThrust',twoLight:'heavySlash',heavy:'doubleSlash',heavyHold:'tripleSlash'},
  balderRapier:{light:'quickThrust',heavy:'doubleThrust'},
  heavyMace:{light:'swing',lightHold:'doubleSwing',heavy:'slam',heavyHold:'charge'},
  heavyGreatsword:{light:'swing',lightHold:'doubleSwing',heavy:'slam',heavyHold:'charge'},
  silverSword:{light:'thrust',lightHold:'rightSlash',heavy:'runningSlash',heavyHold:'tripleSlash'},
  silverSpear:{light:'lunge',lightHold:'triplePoke',heavy:'spin',heavyHold:'spinThrust'},
};
for(const [id,[label,en,category,modelId,length]] of Object.entries(sharedWeapons)){
  const base=WEAPONS[category],moveIds=SHARED_MOVE_NAMES[modelId].map(name=>`${modelId}.${name}`);
  WEAPONS[id]={...base,id,label,en,category,modelId,length,poseProfile:modelId,moveIds,
    requiredMoves:{one:moveIds[0],two:moveIds[0]},inputMapping:Object.fromEntries(Object.entries(playerInputs[modelId]).map(([key,name])=>[key,`${modelId}.${name}`])),balanceStatus:'provisional',
    hands:['one','two'],ar:base.ar,cost:base.cost};
}
const sharedShields={
  blackKnightShield:['黒騎士の盾','blackKnight',56,false],balderShield:['バルデルの盾','balder',56,false],
  buckler:['バックラー','buckler',56,false],heavyTower:['ヘビーナイトのタワーシールド','heavy',82,true],
  silverKnightShield:['シルバーナイトの盾','silver',56,false],
};
for(const [id,[label,modelId,stability,noParry]] of Object.entries(sharedShields))SHIELDS[id]={label,modelId,cut:1,stability,noParry,balanceStatus:'provisional'};
for(const [id,s] of Object.entries(SHIELDS))Object.assign(s,{id,modelId:s.modelId||id,canParry:!s.noParry,
  mount:{hand:[.08,.10,.14],back:[0,0,0]},classification:'defense'});
