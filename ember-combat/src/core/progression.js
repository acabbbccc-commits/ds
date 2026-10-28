import {validateActorEquipment} from '../combat/equipment-validation.js';
import { PLAYER, WEAPONS } from '../data/combat.js';
import { MAX_WEAPON_LEVEL, weaponUpgradeCost } from '../data/weapon-upgrades.js';
import { ARMOR_SETS, RINGS } from '../data/equipment.js';

export const PROGRESS_KEY='ember-progress';
export const ATTRIBUTES = {
  vitality: { label:'HP最大値', base:PLAYER.hp, gain:30, cap:99, unit:'HP' },
  endurance: { label:'持久力最大値', base:PLAYER.stamina, gain:5, cap:13, unit:'ST' },
  estus: { label:'エスト瓶回復量', base:300, gain:30, cap:20, unit:'HP / 本' },
};
const keys=Object.keys(ATTRIBUTES);
const integer=(v,max=1e12)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
export const emptyAllocation=()=>Object.fromEntries(keys.map(k=>[k,0]));
export function levelCost(level) { const n=level-1;return 100+45*n+5*n*n; }

export class Progression {
  constructor(storage, legacy={}) {
    this.storage=storage;this.saveError=false;
    this.data={version:1,souls:0,attributes:emptyAllocation(),ownedArmor:['knight','havel'],armor:'knight',ring:Object.hasOwn(RINGS,legacy.ring)?legacy.ring:'none'};
    this.data.weaponLevels=Object.fromEntries(Object.keys(WEAPONS).map(id=>[id,1]));
    try {
      const saved=JSON.parse(storage?.getItem(PROGRESS_KEY)||'null');
      if(saved?.version===1){
        for(const id of Object.keys(WEAPONS))if(integer(saved.weaponLevels?.[id],MAX_WEAPON_LEVEL)&&saved.weaponLevels[id]>=1)this.data.weaponLevels[id]=saved.weaponLevels[id];
        if(integer(saved.souls))this.data.souls=saved.souls;
        for(const k of keys)if(integer(saved.attributes?.[k],ATTRIBUTES[k].cap))this.data.attributes[k]=saved.attributes[k];
        this.data.ownedArmor=[...new Set(['knight','havel',...(Array.isArray(saved.ownedArmor)?saved.ownedArmor.filter(id=>Object.hasOwn(ARMOR_SETS,id)):[])])];
        if(this.data.ownedArmor.includes(saved.armor))this.data.armor=saved.armor;
        if(Object.hasOwn(RINGS,saved.ring))this.data.ring=saved.ring;
      }
    }catch{this.saveError=true;}
    validateActorEquipment({type:'player',weapon:'sword',shield:'kite',armorSet:this.data.armor},{phase:'save-restore'});
  }
  get level(){return 1+keys.reduce((n,k)=>n+this.data.attributes[k],0);}
  upgradeWeapon(id){
    if(!Object.hasOwn(WEAPONS,id))return false;
    const level=this.data.weaponLevels[id],cost=weaponUpgradeCost(level);
    if(level>=MAX_WEAPON_LEVEL||this.data.souls<cost)return false;
    this.data.souls-=cost;this.data.weaponLevels[id]++;this.save();return true;
  }
  stats(attributes=this.data.attributes){return {maxHp:ATTRIBUTES.vitality.base+attributes.vitality*ATTRIBUTES.vitality.gain,maxStamina:ATTRIBUTES.endurance.base+attributes.endurance*ATTRIBUTES.endurance.gain,estusHeal:ATTRIBUTES.estus.base+attributes.estus*ATTRIBUTES.estus.gain};}
  save(){try{if(!this.storage)throw new Error('Storage unavailable');this.storage.setItem(PROGRESS_KEY,JSON.stringify(this.data));this.saveError=false;}catch{this.saveError=true;}}
  earn(amount){if(!integer(amount)||amount===0)return;this.data.souls=Math.min(1e12,this.data.souls+amount);this.save();}
  quote(plan){
    const attributes={...this.data.attributes};let points=0;
    for(const k of keys){if(!integer(plan[k],ATTRIBUTES[k].cap)||attributes[k]+plan[k]>ATTRIBUTES[k].cap)return null;attributes[k]+=plan[k];points+=plan[k];}
    let cost=0;for(let i=0;i<points;i++)cost+=levelCost(this.level+i);
    return {attributes,points,cost,level:this.level+points,stats:this.stats(attributes),affordable:cost<=this.data.souls};
  }
  levelUp(plan){const q=this.quote(plan);if(!q?.affordable||!q.points)return false;this.data.souls-=q.cost;this.data.attributes=q.attributes;this.save();return true;}
  buyArmor(id){const armor=Object.hasOwn(ARMOR_SETS,id)&&ARMOR_SETS[id];if(!armor||armor.price===null||this.data.ownedArmor.includes(id)||this.data.souls<armor.price)return false;this.data.souls-=armor.price;this.data.ownedArmor.push(id);this.save();return true;}
  equip(armor,ring){if(!this.data.ownedArmor.includes(armor)||!Object.hasOwn(RINGS,ring))return false;validateActorEquipment({type:'player',weapon:'sword',shield:'kite',armorSet:armor},{phase:'save-equip'});this.data.armor=armor;this.data.ring=ring;this.save();return true;}
}
