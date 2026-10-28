import {WEAPONS,SHIELDS,ENEMY_LOADOUTS} from '../data/weapons.js';
import {ARMOR_SETS} from '../data/equipment.js';
import {MOVES,ENEMY_ACTIONS} from '../data/moves.js';
import {MOTIONS} from '../render/motion-registry.js';
import {MODEL_REGISTRY} from '../render/equipment-models.js';
import {attackFrame} from './attack-motion.js';
import {EquipmentError,EquipmentValidationError} from './equipment-errors.js';

const own=(catalog,id)=>Object.hasOwn(catalog,id)?catalog[id]:undefined;
const context=(weaponId,moveId,options={})=>({weaponId,moveId,weapon:own(options.weapons||WEAPONS,weaponId),move:own(options.moves||MOVES,moveId),...options});
function fail(code,c,field,motionId,stage){throw new EquipmentError(code,{...c,field,motionId,stage});}
export function validateMove(moveId,options={}){
  const c=context(options.weaponId,moveId,options),move=c.move;
  if(!move)fail('MOVE_NOT_FOUND',c,'moveIds');
  const registry=options.motions||MOTIONS;
  const check=(d,stage)=>{
    if(typeof d.motionId!=='string'||!d.motionId.trim())fail('MOVE_MOTION_MISSING',c,stage?'sequence.motionId':'motionId',d.motionId,stage);
    if(typeof own(registry,d.motionId)!=='function')fail('MOTION_NOT_REGISTERED',c,'MOTIONS',d.motionId,stage);
  };
  check(move);move.sequence?.forEach((stage,i)=>check(stage,i+1));return move;
}
export function validateWeapon(weaponId,options={}){
  const c=context(weaponId,undefined,options),weapon=c.weapon;
  if(!weapon)fail('WEAPON_NOT_FOUND',c,'weapon');
  if(typeof own(MODEL_REGISTRY.weapon,weapon.modelId)!=='function')fail('EQUIPMENT_NOT_FOUND',c,'modelId',weapon.modelId);
  if(!Array.isArray(weapon.moveIds)||!weapon.moveIds.length)fail('WEAPON_MOVESET_MISSING',c,'moveIds');
  for(const hand of weapon.hands||[])if(!weapon.requiredMoves?.[hand]||!weapon.moveIds.includes(weapon.requiredMoves[hand]))fail('WEAPON_REQUIRED_MOVE_MISSING',c,`requiredMoves.${hand}`);
  if(!weapon.hands?.length)fail('WEAPON_REQUIRED_MOVE_MISSING',c,'hands');
  for(const id of weapon.moveIds)validateMove(id,{...options,weaponId});return weapon;
}
export function validateActorEquipment(actor,options={}){
  validateWeapon(actor.weapon,{...options,actor});
  for(const [id,catalog,field] of [[actor.shield,SHIELDS,'shield'],[actor.armorSet||'knight',ARMOR_SETS,'armorSet']])if(!catalog[id])throw new EquipmentError('EQUIPMENT_NOT_FOUND',{...options,actor,weaponId:actor.weapon,field,source:field==='shield'?'src/data/weapons.js':'src/data/equipment.js'});
  for(const [entry,kind] of [[SHIELDS[actor.shield],'shield'],[ARMOR_SETS[actor.armorSet||'knight'],'armor']])if(typeof own(MODEL_REGISTRY[kind],entry.modelId)!=='function')throw new EquipmentError('EQUIPMENT_NOT_FOUND',{...options,actor,weaponId:actor.weapon,field:`${kind}.modelId`,motionId:entry.modelId});
  return true;
}
export function validateAllowedMove(actor,moveId,options={}){
  const w=validateWeapon(actor.weapon,{...options,actor}),move=validateMove(moveId,{...options,actor,weaponId:actor.weapon});
  const exclusive=!actor.player&&Object.values(ENEMY_ACTIONS[actor.type]||{}).includes(moveId)&&move.weaponId===actor.weapon;
  if(!w.moveIds.includes(moveId)&&!exclusive)fail('MOVE_NOT_ALLOWED_FOR_WEAPON',context(actor.weapon,moveId,{...options,actor}),'moveIds');
  return move;
}
export function validateExecution(actor,options={}){
  if(!actor.data.moveId)throw new EquipmentError('MOVE_NOT_FOUND',{...options,actor,weaponId:actor.weapon,field:'data.moveId'});
  validateAllowedMove(actor,actor.data.moveId,options);
  // Validate the actual execution as well as the catalog; an unexpectedly damaged
  // later stage must stop before contact, even when the catalog remains intact.
  const d=actor.data;
  for(const [i,stage] of [d,...(d.windows||[])].entries()){
    const c=context(actor.weapon,d.moveId,{...options,actor});
    if(typeof stage.motionId!=='string'||!stage.motionId.trim())fail('MOVE_MOTION_MISSING',c,'data.motionId',stage.motionId,i||undefined);
    if(typeof own(options.motions||MOTIONS,stage.motionId)!=='function')fail('MOTION_NOT_REGISTERED',c,'MOTIONS',stage.motionId,i||undefined);
  }return true;
}
export function resolveMotion(data,time,options={}){
  const d=attackFrame(data,time),fn=own(options.motions||MOTIONS,d.motionId);
  if(typeof fn!=='function')throw new EquipmentError(d.motionId?'MOTION_NOT_REGISTERED':'MOVE_MOTION_MISSING',{...options,moveId:data.moveId,motionId:d.motionId,weaponId:options.actor?.weapon,field:'data.motionId'});
  return fn;
}
export function validateCatalog(options={}){
  const errors=[];
  for(const id of Object.keys(options.weapons||WEAPONS))try{validateWeapon(id,{phase:'initialize',...options});}catch(e){errors.push(e);}
  for(const id of Object.keys(options.moves||MOVES))try{validateMove(id,{phase:'initialize',...options});}catch(e){errors.push(e);}
  for(const [type,loadout] of Object.entries(ENEMY_LOADOUTS))try{validateActorEquipment({type,...loadout,armorSet:loadout.armor},{phase:'initialize',...options});}catch(e){errors.push(e);}
  for(const shield of Object.keys(SHIELDS))try{validateActorEquipment({weapon:'sword',shield,armorSet:'knight'},{phase:'initialize',...options});}catch(e){errors.push(e);}
  for(const armorSet of Object.keys(ARMOR_SETS))try{validateActorEquipment({weapon:'sword',shield:'kite',armorSet},{phase:'initialize',...options});}catch(e){errors.push(e);}
  if(errors.length)throw new EquipmentValidationError(errors);
  return {weapons:Object.keys(options.weapons||WEAPONS).length,moves:Object.keys(options.moves||MOVES).length,stages:Object.values(options.moves||MOVES).reduce((n,m)=>n+(m.sequence?.length||1),0),motions:Object.keys(options.motions||MOTIONS).length};
}
