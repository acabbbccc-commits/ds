import * as THREE from 'three';
import {WEAPONS,SHIELDS} from '../data/weapons.js';
import {ARMOR_SETS} from '../data/equipment.js';
import {buildBlackKnightArmor,buildBlackKnightShield,buildBlackKnightSword} from './black-knight-model.js';
import {buildKnightArmor,buildKnightShield,buildKnightWeapon,buildRanged} from './knight-model.js';

const joints=['body','spine','head','rArm','lArm','rElbow','lElbow','rHand','lHand','rLeg','lLeg','rKnee','lKnee'];
export const MODEL_REGISTRY={
  weapon:Object.fromEntries(['sword','axe','curved','mace','dagger','spear','greatsword','blackKnight','balderSword','balderRapier','heavyMace','heavyGreatsword','silverSword','silverSpear'].map(id=>[id,attachWeapon])),
  shield:Object.fromEntries(['kite','cracked','tower','blackKnight','balder','buckler','heavy','silver'].map(id=>[id,attachShield])),
  armor:Object.fromEntries(['knight','havel','blackKnight','balder','heavy','silver'].map(id=>[id,attachArmor])),
};
const material=(color,metalness=.6)=>new THREE.MeshStandardMaterial({color,metalness,roughness:.68});
function box(parent,mat,size,pos){const m=new THREE.Mesh(new THREE.BoxGeometry(...size),mat);m.position.set(...pos);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function palette(family){const silver=family==='silver';return {iron:material(silver?0xaab3ad:family==='heavy'?0x575d58:0x4c514f),edge:material(silver?0xc5b88b:0x9b8d70),dark:material(0x151b1c),blade:material(silver?0xd9dcd1:0xa8b2af,.85),wood:material(0x62452b,0)};}
// All generated resources belong to this slot. Geometry/materials are never shared
// between slots or actors; disposal cannot invalidate another actor's equipment.
export function disposeSlot(groups){
  const geos=new Set(),mats=new Set(),textures=new Set();
  for(const group of groups){group.traverse(o=>{if(o.geometry)geos.add(o.geometry);for(const m of [o.material].flat())if(m){mats.add(m);if(m.map)textures.add(m.map);}});group.removeFromParent();}
  for(const g of geos)g.dispose();for(const m of mats)m.dispose();for(const t of textures)t.dispose();
}
export function attachArmor(rig,id){
  const set=ARMOR_SETS[id],groups=[],view={actor:rig.actor,root:rig.root};
  for(const key of joints){const group=new THREE.Group();group.name=`armor:${id}:${key}`;rig[key].add(group);groups.push(group);view[key]=group;}
  if(set.modelId==='blackKnight')buildBlackKnightArmor(view);
  else if(['balder','heavy','silver'].includes(set.modelId))buildKnightArmor(view,set.modelId);
  else buildBasicArmor(view,set);
  rig.armor=view.armor;rig.cape=view.cape;rig.tabard=view.tabard;
  return groups;
}
function buildBasicArmor(r,set){
  const h=set.modelId==='havel',armor=material(r.actor.player?set.color:['hollow','torch'].includes(r.actor.type)?0x63584c:0x555d58,h?.08:.5),cloth=material(r.actor.player?set.cloth:0x514133,0),leather=material(0x342d28,0),edge=material(h?0xaaa58c:0xb6b6a2),dark=material(0x191d1d,0);r.armor=armor;
  box(r.body,leather,[.38,.22,.25],[0,0,0]);box(r.spine,armor,h?[.69,.56,.43]:[.53,.48,.30],[0,.19,0]);box(r.spine,cloth,[.44,.13,.32],[0,-.03,.015]);box(r.spine,leather,[.56,.06,.34],[0,-.08,0]);
  const helmet=new THREE.Mesh(h?new THREE.CylinderGeometry(.22,.25,.43,6):new THREE.DodecahedronGeometry(.205),r.actor.player||r.actor.hasShield?armor:material(0x8f7966,0));helmet.scale.set(.83,1.13,.9);helmet.position.y=.08;r.head.add(helmet);
  if(!r.actor.player&&!r.actor.hasShield){box(r.head,dark,[.2,.035,.025],[0,.12,.165]);box(r.head,dark,[.1,.04,.023],[0,.005,.17]);}
  else box(r.head,armor,h?[.35,.29,.19]:[.31,.19,.16],[0,h?.035:.07,h?.12:.08]);
  if(h){for(const x of [-.09,0,.09])box(r.head,dark,[.026,.105,.015],[x,.09,.222]);box(r.head,edge,[.39,.055,.29],[0,.25,.04]);}
  else if(r.actor.player||r.actor.hasShield){box(r.head,dark,[.265,.026,.012],[0,.1,.167]);box(r.head,edge,[.023,.17,.02],[0,.04,.174]);}
  for(const arm of [r.rArm,r.lArm]){box(arm,armor,[.21,.18,.26],[0,0,0]);box(arm,cloth,[.14,.31,.14],[0,-.20,0]);if(h){const shoulder=new THREE.Mesh(new THREE.DodecahedronGeometry(.25),armor);shoulder.scale.set(1,.78,1);shoulder.position.y=.03;arm.add(shoulder);}}
  if(h)for(const x of [-.23,0,.23])box(r.spine,edge,[.055,.4,.025],[x,.19,.23]);
  for(const elbow of [r.rElbow,r.lElbow]){box(elbow,armor,h?[.23,.29,.24]:[.14,.27,.16],[0,-.12,0]);box(elbow,leather,[.14,.12,.15],[0,-.28,0]);}
  for(const leg of [r.rLeg,r.lLeg])box(leg,cloth,[.21,.38,.24],[0,-.19,0]);
  for(const knee of [r.rKnee,r.lKnee]){box(knee,armor,h?[.26,.37,.29]:[.18,.34,.21],[0,-.16,0]);box(knee,leather,[.22,.13,.35],[0,-.35,.07]);}
  r.tabard=box(r.body,cloth,[.34,.32,.05],[0,-.24,-.17]);
}
export function attachWeapon(rig,id){
  const w=WEAPONS[id],group=new THREE.Group();group.name=`weapon:${id}`;rig.weapon.add(group);rig.knightMelee=group;
  if(w.modelId==='blackKnight')buildBlackKnightSword({weapon:group,blackKnightMaterials:{iron:material(0x343b40),rim:material(0x7b6850),black:material(0x080b0e)}});
  else if(w.poseProfile!=='basic')buildKnightWeapon(group,{family:w.poseProfile.startsWith('heavy')?'heavy':w.poseProfile.startsWith('silver')?'silver':'balder'},w.modelId,palette(w.poseProfile.startsWith('silver')?'silver':'balder'));
  else rig.buildBasicWeapon(id,group);
  return [group];
}
export function attachShield(rig,id){
  const s=SHIELDS[id],group=new THREE.Group();group.name=`shield:${id}`;rig.shield.add(group);
  if(s.modelId==='blackKnight')buildBlackKnightShield({shield:group,blackKnightMaterials:{iron:material(0x343b40),rim:material(0x7b6850)}});
  else if(['balder','heavy','silver','buckler'].includes(s.modelId))buildKnightShield({shield:group},palette(s.modelId),s.modelId);
  else{
    const steel=material(0x788080),edge=material(0xb6b6a2),leather=material(0x342d28,0),shape=new THREE.Shape();
    if(id==='cracked')shape.absarc(0,0,.31,0,Math.PI*2,false);
    else{shape.moveTo(-.31,.35);shape.lineTo(.31,.35);shape.lineTo(.29,-.08);shape.lineTo(0,-.48);shape.lineTo(-.29,-.08);shape.closePath();}
    const face=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.05,bevelEnabled:false}),steel);face.castShadow=true;group.add(face);
    box(group,edge,[.035,.65,.018],[0,.02,.061]);box(group,edge,[.48,.035,.018],[0,.17,.061]);
    box(group,leather,[.17,.04,.04],[-.06,-.09,-.10]);for(const x of [-.13,.01])box(group,leather,[.025,.04,.10],[x,-.09,-.05]);
  }return [group];
}
export function attachRanged(rig,model){
  if(!model)return [];
  rig.knightRanged=new THREE.Group();rig.weapon.add(rig.knightRanged);buildRanged(rig,palette('silver'),model==='greatbow');return [rig.knightRanged];
}
