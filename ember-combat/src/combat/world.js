import { ENEMY_LOADOUTS, basicMoveId, ATTACK_HOLD_SECONDS } from '../data/weapons.js';
import { instantiateMove, enemyMoveId } from '../data/moves.js';
import { validateActorEquipment,validateAllowedMove,validateExecution } from './equipment-validation.js';
import { weaponAttack, weaponPoise } from '../data/weapon-upgrades.js';
import { WAVE_DIFFICULTIES, WAVE_REGIONS } from '../data/waves.js';
import { PLAYER, WEAPONS, SHIELDS, ENEMIES, ROLLS, ITEMS, PARRY, rollClass, damage } from '../data/combat.js';
import { clamp, angleDelta, facing, distance, forward, smooth } from '../core/math.js';
import { attackTouches, isFrontalAttack } from './parry-timing.js';
import { attackFrame, attackRoot, attackAngle } from './attack-motion.js';
import { separateActors } from './actor-spacing.js';
import { KNIGHT_ENEMIES, knightRegion } from '../data/knights.js';
import { knightAI, launchProjectile, updateProjectiles } from './knight-combat.js';
import { ARMOR_SETS, equipmentStats } from '../data/equipment.js';

const BACKSTAB = { range: 2, rearHalfAngle: Math.PI * .3, facingTolerance: Math.PI * .3 };
export const WAVE_COUNTS = Object.freeze([1,1,2,2,3,3,1]);


let nextId = 0;
export function actor(type, x, z, options = {}) {
  const p = type === 'player'; const s = p ? PLAYER : ENEMIES[type];
  const loadout=ENEMY_LOADOUTS[type];
  const result={ id: nextId++, type, player: p, x, z, y: 0, vy: 0, angle: p ? Math.PI : 0,
    hp: s.hp, maxHp: s.hp, stamina: p ? s.stamina : 95, maxStamina: p ? s.stamina : 95,
    defense: s.defense, poise: s.poise, maxPoise: s.poise, poiseTimer: 0,
    weapon: loadout?.weapon||s.weapon||'sword', shield: loadout?.shield||'kite',armorSet:loadout?.armor||'knight',rangedModel:loadout?.rangedModel, hasShield: p || !!s.shield, ranged:!!s.ranged,
    load: 35, twoHand: false, state: 'idle', time: 0, duration: 0, data: {}, canRiposte:s.canRiposte!==false,
    regenDelay: 0, guard: false, speed: 0, walkPhase: 0, combo: 0, comboUntil: 0,
    brain: .8, healingUsed: false, bleed: 0, poison: 0, buff: 'none', buffTimer: 0,
    ...options };
  validateActorEquipment(result,{phase:'spawn'});return result;
}
export class CombatWorld {
  constructor(options = {}) { this.options = options; this.events = []; this.clock = 0; this.hitstop = 0; this.lock = null; this.souls = 0; this.kills = 0; this.finished = false; this.dodgeHold = 0; this.buffer = null; this.reset(options); }
  reset(options = this.options) {
    this.attackHolds={};
    this.equipmentFault=null;
    this.pendingWeaponSwitches=0;
    this.pendingShieldSwitches=0;
    this.pendingArmorSwitches=0;
    this.options = options; this.events = []; this.clock = 0; this.lock = null; this.hitstop = 0; this.souls = 0; this.kills = 0; this.finished = false; this.buffer = null; this.dodgeHold = 0;
    this.progression=options.progression||null;this.outcome=null;this.resultRestored=false;
    this.player = actor('player', 0, 4.6, { weapon: options.weapon || 'sword', load: +(options.load ?? 35), shield: options.shield || 'kite', maxPoise: options.load > 50 ? 61 : options.load <= 25 ? 0 : 21, poise: options.load > 50 ? 61 : options.load <= 25 ? 0 : 21,ring:options.ring||'none' });
    if(this.player.ring==='wolf'){this.player.maxPoise+=40;this.player.poise=this.player.maxPoise;}
    if(this.player.ring==='havel')this.player.load/=1.5;
    if(this.player.ring==='favor'){this.player.load/=1.2;this.player.maxHp=Math.round(this.player.hp*1.2);this.player.hp=this.player.maxHp;this.player.maxStamina*=1.2;this.player.stamina=this.player.maxStamina;}
    if(this.progression){
      const {armor,ring}=this.progression.data;
      Object.assign(this.player,equipmentStats(this.progression.stats(),armor,ring),{armorSet:armor,ring});
      this.player.weaponLevels={...this.progression.data.weaponLevels};
      this.player.hp=this.player.maxHp;this.player.stamina=this.player.maxStamina;this.player.poise=this.player.maxPoise;
    }else if(ARMOR_SETS[options.armorSet]){
      Object.assign(this.player,equipmentStats({maxHp:PLAYER.hp,maxStamina:PLAYER.stamina,estusHeal:300},options.armorSet,this.player.ring),{armorSet:options.armorSet});
      this.player.hp=this.player.maxHp;this.player.stamina=this.player.maxStamina;this.player.poise=this.player.maxPoise;
    }
    this.blackKnightMode=options.mode==='blackKnight';this.knightDrill=null;
    this.knightCatalogMode=options.mode==='knight';this.enemyDrill=null;this.projectiles=[];this.nextProjectileId=0;
    const selected=this.knightCatalogMode?(KNIGHT_ENEMIES[options.knightVariant]?options.knightVariant:'balderSword'):options.encounter;
    const types = KNIGHT_ENEMIES[selected]?[selected]:this.blackKnightMode||options.encounter==='blackKnight' ? ['blackKnight'] : options.encounter === 'group' ? ['hollow','soldier','spear'] : options.encounter === 'hollow' ? ['hollow'] : options.encounter === 'spear' ? ['spear'] : options.encounter === 'torch' ? ['torch'] : options.encounter === 'soldier-solo' ? ['soldier'] : ['soldier','hollow'];
    this.enemies = types.map((type,i) => actor(type, types.length === 2 ? i*3.2 : types.length > 1 ? (i-1)*3.2 : 0, types.length === 2 ? -.8-i*.7 : types.length > 1 ? -3-i*.7 : -.8, { brain: .9+i*.7 }));
    for(const enemy of this.enemies){const region=knightRegion(enemy.type,options.knightRegion);if(region){enemy.hp=enemy.maxHp=region.hp;enemy.soulReward=region.souls;enemy.region=region.id;}}
    this.flasks = 5;this.timeScale=1; this.itemIndex=0;this.itemCounts={blossom:3,fire:3,lightning:3,magic:3,ironflesh:3,defense:3};this.message = ''; this.messageUntil = 0;this.locomotion='idle';this.previousY=0;this.forwardTap=-99;this.aiFrozen=false;this.testDrill=false;this.testShield=false;this.testSuspendAir=false;
    this.emit('reset');
    this.waveDifficulty=Object.hasOwn(WAVE_DIFFICULTIES,options.waveDifficulty)?options.waveDifficulty:'easy';
    this.waveMode=options.mode==='wave';this.wave=0;this.wavePending=false;
    if(this.waveMode){this.enemies=[];this.spawnWave();}
  }
  spawnWave() {
    if(this.finished||this.wave>=WAVE_COUNTS.length)return;
    const pool=this.wave===WAVE_COUNTS.length-1?['blackKnight']:[...WAVE_DIFFICULTIES[this.waveDifficulty].types],count=WAVE_COUNTS[this.wave++];
    const towardCenter=Math.atan2(-this.player.x,-this.player.z);
    for(let i=0;i<count;i++){
      const type=pool.splice(Math.floor(Math.random()*pool.length),1)[0];
      const angle=towardCenter+(i-(count-1)/2)*.65;
      const x=clamp(this.player.x+Math.sin(angle)*5,-6,10.5),z=clamp(this.player.z+Math.cos(angle)*5,-10.5,10.5);
      const enemy=actor(type,x,z,{y:this.ground(x,z),angle:facing({x,z},this.player),brain:.9+i*.7});
      const region=knightRegion(type,WAVE_REGIONS[type]);
      if(region){enemy.hp=enemy.maxHp=region.hp;enemy.soulReward=region.souls;enemy.region=region.id;}
      this.enemies.push(enemy);
    }
    this.wavePending=false;this.lock=null;
    this.say(`ウェーブ ${this.wave} / ${WAVE_COUNTS.length}${this.wave===WAVE_COUNTS.length?' — 黒騎士':''}`);
    this.emit('waveStarted',this.player,{wave:this.wave,count});
  }
  emit(type, a = this.player, extra = {}) { this.events.push({type, id:a?.id, x:a?.x || 0, y:a?.y || 0, z:a?.z || 0, ...extra}); }
  drainEvents() { return this.events.splice(0); }
  get totalSouls(){return this.progression?.data.souls??this.souls;}
  // Called when the result screen opens, after the death/victory presentation.
  restoreAfterBattle(){
    if(!this.finished||this.resultRestored)return false;
    const p=this.player;p.hp=p.maxHp;p.stamina=p.maxStamina;p.poise=p.maxPoise;
    if(p.basePoise!==undefined){p.maxPoise=p.basePoise;p.poise=p.maxPoise;delete p.basePoise;}
    for(const key of ['bleed','poison','toxic','poisonBuild','toxicBuild','curseBuild','regenDelay','staminaBuff','buffTimer','defenseBuff','ironTimer'])p[key]=0;
    p.buff='none';p.cursed=false;this.flasks=5;
    for(const item of ITEMS)if(item.id!=='estus')this.itemCounts[item.id]=3;
    this.resultRestored=true;return true;
  }
  setState(a, state, duration = 0, data = {}) {
    const previous=a.state,oldData=a.data;
    const motions=['attack','roll','backstep','kick','stance','critical','heal','plunge','parry','item','cast','stagger','guardbreak'];
    if(a.player&&motions.includes(previous)&&previous!==state){
      const motion=previous==='attack'?oldData.kind:previous==='critical'?oldData.kind:previous;
      const success=state==='idle'||(previous==='plunge'&&state==='landing');
      this.emit('motionResult',a,{motion,success,reason:success?'モーション完了':`${state}で中断`,connected:oldData.hit instanceof Set?oldData.hit.size:!!oldData.hit});
    }
    a.state=state; a.time=0; a.duration=duration; a.data=data; a.guard=false;
    if(previous==='attack'&&oldData.restoreTwoHand!==undefined)a.twoHand=oldData.restoreTwoHand;
    if(a.player&&previous!==state){this.emit('stateChanged',a,{previous,state,duration});if(motions.includes(state))this.emit('motionStarted',a,{motion:state==='attack'?data.kind:state==='critical'?data.kind:state});}
  }
  spend(a, cost) { if (a.stamina <= 0) {if(a.player)this.emit('actionRejected',a,{reason:'スタミナ不足',state:a.state});return false;} a.stamina = Math.max(-50, a.stamina-cost); a.regenDelay = PLAYER.regenDelay; return true; }
  say(text) { this.message=text; this.messageUntil=this.clock+2; }
  available(a) { return a.hp>0 && ['idle','guard'].includes(a.state); }
  live() { return this.enemies.filter(a=>a.hp>0); }
  nearestLockTarget() {
    return this.live().filter(a=>distance(a,this.player)<18&&this.lineOfSight(this.player,a)).sort((a,b)=>distance(a,this.player)-distance(b,this.player))[0] || null;
  }
  toggleLock() {
    if (this.lock) { this.lock = null;this.emit('lockReleased',this.player,{reason:'手動解除'}); return; }
    this.lock=this.nearestLockTarget();
    if(this.lock) this.emit('lock', this.lock);else this.emit('actionRejected',this.player,{reason:'対象なし / 距離・遮蔽',state:this.player.state});
  }
  lineOfSight(a,b){for(let i=1;i<12;i++){const t=i/12;if(this.ground(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t)>(a.y+1.2)+(b.y-a.y)*t)return false;}return true;}
  switchLock(sign) {
    const list=this.live().filter(a=>distance(a,this.player)<18).sort((a,b)=>facing(this.player,a)-facing(this.player,b));
    if(list.length<2) return;
    this.lock=list[(list.indexOf(this.lock)+sign+list.length)%list.length]; this.emit('lock',this.lock);
  }
  weaponAR(a){return weaponAttack(a.weapon,a.player?(a.weaponLevels?.[a.weapon]||1):1);}
  startAttack(a, kind='light') {
    if (!this.available(a)) return false;
    validateActorEquipment(a,{phase:'start'});
    if(a.type==='blackKnight')return this.startBlackKnightAttack(a,kind==='light'?'combo':kind==='heavy'?'pound':kind);
    if(KNIGHT_ENEMIES[a.type])return this.startKnightAttack(a,kind==='light'?({balderSword:'thrust',balderRapier:'quickThrust',balderCrossbow:'shot',heavyMace:'swing',heavyGreatsword:'swing',silverSword:'thrust',silverSpear:'lunge',silverGreatbow:'greatShot'})[a.type]:kind);
    if(a.player && kind==='light' && a.y>this.ground(a.x,a.z)+.2) { if(this.spend(a,25)) { this.setState(a,'plunge',2,{hit:new Set(),height:a.y}); a.vy=-5; this.emit('swing',a,{heavy:true}); return true; } return false; }
    if(a.player && kind==='light') {
      const target=this.live().find(e=>{
        if(Math.abs(a.y-e.y)>=.5)return false;
        if(e.state==='parried')return e.canRiposte!==false&&distance(a,e)<1.65 && Math.abs(angleDelta(a.angle,facing(a,e)))<.7 && Math.abs(angleDelta(e.angle,facing(e,a)))<1.3;
        return distance(a,e)<BACKSTAB.range && this.available(e) && Math.abs(angleDelta(e.angle+Math.PI,facing(e,a)))<BACKSTAB.rearHalfAngle && Math.abs(angleDelta(a.angle,e.angle))<BACKSTAB.facingTolerance && !a.guard;
      });
      if(target && this.spend(a,20)) { this.startCritical(a,target,target.state==='parried'?'riposte':'backstab'); return true; }
    }
    const mapping=WEAPONS[a.weapon].inputMapping;
    if(a.player&&mapping!=='legacy'){
      const id=(kind==='light'&&a.twoHand&&mapping.twoLight)||mapping[kind];
      return id?this.startMove(a,id):false;
    }
    const combo=this.clock<a.comboUntil?a.combo:0;
    return this.startMove(a,basicMoveId(a.weapon,kind==='light'&&a.guard&&a.weapon==='spear'&&!a.twoHand?'shieldPoke':kind,a.twoHand,combo));
  }
  equip(a,changes){
    const candidate={...a,...changes};validateActorEquipment(candidate,{phase:'equip'});
    if(a.state==='attack')this.setState(a,'idle');
    Object.assign(a,changes);if(a.player)this.attackHolds={};if(changes.weapon)a.ranged=false;a.combo=0;a.comboUntil=0;a.guard=false;a.visualJump=0;
    if(changes.armorSet&&a.player){Object.assign(a,equipmentStats(this.progression?.stats()||{maxHp:a.maxHp/(a.ring==='favor'?1.2:1),maxStamina:a.maxStamina/(a.ring==='favor'?1.2:1),estusHeal:a.estusHeal||300},a.armorSet,a.ring));a.poise=a.maxPoise;}
    a.hp=Math.min(a.hp,a.maxHp);a.stamina=Math.min(a.stamina,a.maxStamina);
    this.emit('equipmentChanged',a,changes);return true;
  }
  startMove(a,moveId){
    const definition=validateAllowedMove(a,moveId,{phase:'start'});
    if(this.equipmentFault||!this.available(a))return false;
    const previousHand=a.twoHand,required=definition.twoHanded;
    if(!definition.hands.includes(!a.player&&required?'two':a.twoHand?'two':'one')){this.emit('actionRejected',a,{reason:'技の持ち方条件に適合しません',moveId});return false;}
    if(definition.requiresShield&&!a.hasShield){this.emit('actionRejected',a,{reason:'盾が必要な技です',moveId});return false;}
    const data=instantiateMove(definition,a);
    if(a.player){const arScale=this.weaponAR(a)/WEAPONS[a.weapon].ar,poiseScale=weaponPoise(a.weapon,a.weaponLevels?.[a.weapon]||1)/WEAPONS[a.weapon].poise;for(const frame of [data,...(data.windows||[])]){frame.ar*=arScale;frame.poise*=poiseScale;}}
    else if(data.profile==='basic'){data.ar=ENEMIES[a.type].ar*(data.kind==='heavy'?1.15:1);data.windup+=.30;data.recovery+=.25;data.duration=data.windup+data.active+data.recovery;}
    // Enemy attacks retain authored power and zero cost; player copies always pay.
    if(a.player||data.profile==='basic'){if(!this.spend(a,data.cost))return false;}
    if(!a.player){if(required)a.twoHand=true;data.restoreTwoHand=previousHand;if(!data.switchToMelee){a.ranged=!!data.projectile;if(a.ranged)a.hasShield=false;}}
    const shieldPoke=!!definition.shieldPoke;
    this.setState(a,'attack',data.duration,{...data,shieldPoke});a.guard=shieldPoke;a.speed=0;
    if(shieldPoke&&a.player)this.emit('motionConfirmed',a,{motion:'shieldPoke',result:'盾チク開始成功'});
    if(data.profile==='basic'){a.combo=1-data.combo;a.comboUntil=this.clock+1.5;}
    this.emit('attackStart',a,{kind:data.attackId||data.kind,moveId,motionId:data.motionId,motion:data.motion,label:data.label});return true;
  }
  startBlackKnightAttack(a,id){return this.startMove(a,enemyMoveId('blackKnight',id));}
  startKnightAttack(a,id){const started=this.startMove(a,enemyMoveId(a.type,id));if(started&&!a.data.switchToMelee)a.hasShield=!a.ranged&&(ENEMIES[a.type].shield||a.rangedModel==='greatbow');return started;}
  stopForEquipmentError(error){
    if(this.equipmentFault)return;this.equipmentFault=error;this.buffer=null;
    for(const a of [this.player,...this.enemies])a.speed=0;
    this.emit('equipmentError',this.player,{error:error.toJSON?.()||{message:error.message}});
  }
  startParry(a){if(!this.available(a)||a.twoHand||!a.hasShield||SHIELDS[a.shield].noParry)return false;if(!this.spend(a,10))return false;this.setState(a,'parry',PARRY.duration);this.emit('parrySwing',a);return true;}
  startCritical(a,target,kind) {
    if(kind==='riposte'&&target.canRiposte===false)return false;
    const dir=forward(target.angle); a.angle=kind==='backstab'?target.angle:target.angle+Math.PI;
    const sign=kind==='backstab'?-1:1; a.x=target.x+dir.x*1.05*sign; a.z=target.z+dir.z*1.05*sign;
    this.setState(a,'critical',2.25,{target,kind,hit:false}); this.setState(target,'victim',2.55,{attacker:a,kind});
    this.emit('criticalStart',a,{kind}); this.say(kind==='riposte'?'致命の一撃':'バックスタブ');
  }
  startRoll(a, dir) {
    const rc=rollClass(a.load); if(!rc){if(a.player)this.emit('actionRejected',a,{reason:'重量過多：回避不可',state:a.state});return false;} if(!this.available(a) || !this.spend(a,20)) return false;
    const ninja=a.ring==='ninja'&&rc==='light';const d=ROLLS[rc], length=Math.hypot(dir.x,dir.z);
    const backstep=length<.15; const f=forward(a.angle);
    dir=backstep?{x:-f.x,z:-f.z}:{x:dir.x/length,z:dir.z/length};
    if(a.player&&this.lock&&!backstep){const local=Math.atan2(dir.x,dir.z)-a.angle;dir=forward(a.angle+Math.round(local/(Math.PI/2))*(Math.PI/2));}
    this.setState(a,backstep?'backstep':'roll',backstep?.63:d.duration,{dir,rc,ninja,distance:backstep?1.25:ninja?4:d.distance,invincible:backstep?0:ninja?13/30:d.invincible});
    this.emit('roll',a,{weight:rc}); return true;
  }
  kick(a) { if(a.weapon==='curved'){this.startAttack(a,'retreat');return;}if(!this.available(a)||!this.spend(a,20))return; this.setState(a,'kick',.83,{hit:false}); this.emit('cloth',a); }
  heal(a) { if(!this.available(a))return;if(a.player&&!this.flasks){this.emit('actionRejected',a,{reason:'エスト残数なし',state:a.state});return;} if(a.player)this.flasks--; this.setState(a,'heal',1.05,{healed:false}); this.emit('drink',a); }
  useItem(a){const item=ITEMS[this.itemIndex];if(item.id==='estus'){this.heal(a);return;}if(!this.available(a))return;if(!this.itemCounts[item.id]){this.emit('actionRejected',a,{reason:'アイテム残数なし',state:a.state});return;}this.itemCounts[item.id]--;this.setState(a,item.cast?'cast':'item',item.duration,{item:item.id,used:false});this.emit('cloth',a);}
  applyItem(a,id){if(id==='blossom'){a.staminaBuff=60;}else if(id==='ironflesh'){a.ironTimer=30;a.basePoise=a.maxPoise;a.maxPoise=121;a.poise=121;}else if(id==='defense'){a.defenseBuff=60;}else{a.buff=id;a.buffTimer=60;}this.emit('itemUsed',a,{item:id});this.emit('motionConfirmed',a,{motion:id,result:'使用成功'});}
  controls(input, dt, cameraYaw) {
    if(this.finished)return;
    const a=this.player; const p=input.pressed || {}, h=input.held || {}, r=input.released || {};
    if(p.weaponNext && a.hp>0)this.pendingWeaponSwitches++;
    if(p.shieldNext && a.hp>0)this.pendingShieldSwitches++;
    if(p.armorNext && a.hp>0)this.pendingArmorSwitches++;
    if(this.pendingArmorSwitches && this.available(a)) {
      const armors=Object.keys(ARMOR_SETS);
      this.equip(a,{armorSet:armors[(armors.indexOf(a.armorSet)+this.pendingArmorSwitches)%armors.length]});
      this.pendingArmorSwitches=0;
      this.say(ARMOR_SETS[a.armorSet].label);
      this.emit('armorChanged',a,{armorSet:a.armorSet});
    }
    if(this.pendingShieldSwitches && this.available(a)) {
      const shields=Object.keys(SHIELDS);
      this.equip(a,{shield:shields[(shields.indexOf(a.shield)+this.pendingShieldSwitches)%shields.length]});
      this.pendingShieldSwitches=0;
      this.say(SHIELDS[a.shield].label);
      this.emit('shieldChanged',a,{shield:a.shield});
    }
    if(this.pendingWeaponSwitches && this.available(a)) {
      const weapons=Object.keys(WEAPONS);
      this.equip(a,{weapon:weapons[(weapons.indexOf(a.weapon)+this.pendingWeaponSwitches)%weapons.length]});
      this.pendingWeaponSwitches=0;a.combo=0;a.comboUntil=0;
      this.say(WEAPONS[a.weapon].label);
      this.emit('weaponChanged',a,{weapon:a.weapon});
    }
    if(p.lock)this.toggleLock();
    if(this.lock && (this.lock.hp<=0 || distance(a,this.lock)>20||!this.lineOfSight(a,this.lock))) { this.lock=null;this.emit('lockReleased',a,{reason:'距離・視線・対象消滅'}); }
    if(p.itemNext||p.itemPrev){this.itemIndex=(this.itemIndex+(p.itemNext?1:-1)+ITEMS.length)%ITEMS.length;this.emit('itemSelected',a,{item:ITEMS[this.itemIndex].label});}
    if(this.lock && Math.abs(input.camera?.x||0)>.7 && this.clock>(this.switchAt||0)) { this.switchLock(Math.sign(input.camera.x)); this.switchAt=this.clock+.35; }
    const currentMove=input.move||{x:0,y:0};const m=(p.light||p.heavy)&&Math.hypot(currentMove.x,currentMove.y)<.1&&input.actionMove?input.actionMove:currentMove, yaw=this.lock?facing(a,this.lock):cameraYaw;
    const f=forward(yaw), right={x:-f.z,z:f.x};
    const dir={x:f.x*-m.y+right.x*m.x,z:f.z*-m.y+right.z*m.x};
    if(m.y<-.75 && (this.previousY||0)>-.3) this.forwardTap=this.clock;
    this.previousY=m.y;
    if(p.dodge)this.dodgeDir=null;
    if(h.dodge){this.dodgeHold+=dt;if(Math.hypot(dir.x,dir.z)>.15){this.dodgeDir={...dir};this.dodgeDirAt=this.clock;}}
    if(r.dodge) {let dodgeDir=dir;if(Math.hypot(dir.x,dir.z)<.15){if(input.dodgeMove){const dm=input.dodgeMove;dodgeDir={x:f.x*-dm.y+right.x*dm.x,z:f.z*-dm.y+right.z*dm.x};}else if(this.dodgeDir&&this.clock-this.dodgeDirAt<.1)dodgeDir=this.dodgeDir;}if(this.dodgeHold<.3 || a.speed<1) this.queue('dodge',dodgeDir); this.dodgeHold=0;this.dodgeDir=null; }
    const sprint=h.dodge && this.dodgeHold>.3 && Math.hypot(m.x,m.y)>.2 && a.stamina>0 && a.load<=100;
    if(WEAPONS[a.weapon].inputMapping==='legacy'){
      if(p.light) this.queue(this.clock-(this.forwardTap??-99)<.15?'kick':sprint?'running':'light',dir);
      if(p.heavy) this.queue(this.clock-(this.forwardTap??-99)<.15?'jump':'heavy',dir);
    }else{
      const mapping=WEAPONS[a.weapon].inputMapping;
      for(const button of ['light','heavy']){
        if(p[button]){
          if(mapping[button+'Hold'])this.attackHolds[button]={elapsed:0,dir:{...dir},weapon:a.weapon,twoHand:a.twoHand};
          else this.queue(button,dir);
        }
        const hold=this.attackHolds[button];
        if(!hold)continue;
        if(hold.weapon!==a.weapon||hold.twoHand!==a.twoHand||a.hp<=0){delete this.attackHolds[button];continue;}
        if(h[button])hold.elapsed+=dt;
        if(hold.elapsed>=ATTACK_HOLD_SECONDS){this.queue(button+'Hold',hold.dir);delete this.attackHolds[button];}
        else if(r[button]){this.queue(button,hold.dir);delete this.attackHolds[button];}
        else if(!h[button])delete this.attackHolds[button];
      }
    }
    if(p.parry)this.queue('parry',dir);
    if(p.stance)this.queue('stance',dir);
    if(p.heal)this.queue('heal',dir);
    if(this.available(a))a.guard=!!h.guard&&(a.hasShield||a.twoHand);
    if(this.buffer && this.clock-this.buffer.at>.38) {this.emit('inputExpired',a,{action:this.buffer.action,state:a.state});this.buffer=null;}
    if(this.available(a) && this.buffer) {
      const {action,dir:storedDir}=this.buffer; this.buffer=null;
      if(action==='dodge') this.startRoll(a,storedDir);
      else if(action==='parry') {
        if(a.twoHand)this.startAttack(a,'heavy');
        else if(!a.hasShield)this.emit('actionRejected',a,{reason:'盾がないためパリィできません'});
        else if(SHIELDS[a.shield].noParry)this.kick(a);
        else this.startParry(a);
      } else if(action==='stance'){this.setState(a,'stance',.42);a.twoHand=!a.twoHand;this.emit('cloth',a);}
      else if(action==='heal')this.useItem(a);
      else if(action==='kick')this.kick(a);
      else { if(Math.hypot(dir.x,dir.z)>.2 && !this.lock)a.angle=Math.atan2(dir.x,dir.z); this.startAttack(a,action); }
    }
    if(this.available(a)) {
      a.guard=!!h.guard&&(a.hasShield||a.twoHand); a.state=a.guard?'guard':'idle';
      if(this.lock)a.angle+=clamp(angleDelta(a.angle,facing(a,this.lock)),-dt*9,dt*9);
      const len=Math.hypot(dir.x,dir.z);
      const speed=(a.ironTimer>0?1:a.load>100?1.1:a.guard?1.5:sprint?5.2:2.65)*Math.min(1,len);
      if(len>.08) {
        if(!this.lock)a.angle+=clamp(angleDelta(a.angle,Math.atan2(dir.x,dir.z)),-dt*9,dt*9);
        a.x+=dir.x/(len||1)*speed*dt;a.z+=dir.z/(len||1)*speed*dt;
        if(sprint){a.stamina=Math.max(0,a.stamina-16*dt);a.regenDelay=.4;}
      }
      a.speed=speed;
      const locomotion=speed>.1?(sprint?'sprint':a.guard?'guardWalk':this.lock?'strafe':'walk'):(a.guard?'guard':'idle');
      if(locomotion!==this.locomotion){this.locomotion=locomotion;if(locomotion!=='idle')this.emit('locomotion',a,{motion:locomotion});}
    } else a.speed=0;
  }
  queue(action,dir) { if(this.buffer)this.emit('inputReplaced',this.player,{action:this.buffer.action,replacement:action});this.buffer={action,dir:{...dir},at:this.clock};this.emit('inputQueued',this.player,{action,state:this.player.state}); }
  ai(a,dt) {
    if(this.finished){a.speed=0;return;}
    if(KNIGHT_ENEMIES[a.type]&&this.enemyDrill?.mode==='repeat'){knightAI(this,a,dt);return;}
    if(a.type==='blackKnight'&&this.knightDrill){
      const drill=this.knightDrill;a.speed=0;
      if(drill.mode==='preview')return;
      if(drill.mode==='repeat'&&this.available(a)){
        a.brain-=dt;
        if(a.brain<=0){a.x=0;a.z=0;a.y=this.ground(0,0);a.angle=0;this.startBlackKnightAttack(a,drill.attack);a.brain=1.1;}
        return;
      }
    }
    if(this.aiFrozen){if(this.available(a)){a.guard=this.testShield;a.state=a.guard?'guard':'idle';}a.speed=0;return;}
    if(this.testDrill){if(!this.available(a))return;a.speed=0;a.brain-=dt;a.angle=facing(a,this.player);if(a.brain<=0){this.startAttack(a,'light');a.brain=2.3;}return;}
    if(!this.available(a)||this.player.hp<=0)return;
    if(a.type==='blackKnight'){this.blackKnightAI(a,dt);return;}
    if(KNIGHT_ENEMIES[a.type]){knightAI(this,a,dt);return;}
    const d=distance(a,this.player); const turn=angleDelta(a.angle,facing(a,this.player));
    a.angle+=clamp(turn,-dt*2.5,dt*2.5); a.brain-=dt; a.guard=false; a.speed=0;
    if(d>12)return;
    if(a.hp<a.maxHp*.4 && !a.healingUsed && d>3.2){a.healingUsed=true;this.heal(a);return;}
    const range=WEAPONS[a.weapon].range;
    if(d>range*.87) { const f=forward(a.angle); a.speed=d>6?1.8:1.15; a.x+=f.x*a.speed*dt;a.z+=f.z*a.speed*dt; a.guard=a.hasShield && d<4 && Math.sin(this.clock*.9+a.id)>.05; }
    else if(a.brain<=0 && Math.abs(turn)<.5) { this.startAttack(a,Math.sin(this.clock+a.id)>.6?'heavy':'light'); a.brain=1.1+(a.id%3)*.25; return; }
    else a.guard=a.hasShield && a.stamina>15 && Math.sin(this.clock*1.5+a.id)>.0;
    if(a.guard)a.state='guard'; else a.state='idle';
  }
  blackKnightAI(a,dt) {
    const d=distance(a,this.player),turn=angleDelta(a.angle,facing(a,this.player));
    a.angle+=clamp(turn,-dt*1.9,dt*1.9);a.brain-=dt;a.speed=0;a.guard=false;
    if(d>14)return;
    if(a.brain<=0&&Math.abs(turn)<.42){
      let id;
      if(d>3.4&&d<8.2)id='running';
      else if(d<2.85){
        const pool=d<1.65&&this.player.guard?['bash','combo','golf']:['combo','pound','golf','stab','charged'];
        id=pool[(a.attackCycle||0)%pool.length];a.attackCycle=(a.attackCycle||0)+1;
      }
      if(id){this.startBlackKnightAttack(a,id);a.brain=.85;return;}
    }
    if(d>1.90){const f=forward(a.angle);a.speed=d>6?2.1:1.15;a.x+=f.x*a.speed*dt;a.z+=f.z*a.speed*dt;}
    a.guard=a.stamina>20&&d<4&&Math.sin(this.clock*.8)>.15;a.state=a.guard?'guard':'idle';
  }
  invulnerable(a) {
    return ['critical','victim','dead'].includes(a.state) || (a.state==='roll' && a.time < a.data.invincible) ||
      // Keep a successful parry protected until its riposte opening closes.
      (a.player && this.enemies.some(e=>e.hp>0 && e.state==='parried' && e.time<e.duration && e.data.parriedBy===a.id));
  }
  hit(attacker,target,data,critical=false) {
    if(this.finished||target.hp<=0)return false;
    if(this.invulnerable(target)){if(target.player&&target.state==='roll'&&!target.data.evaded){target.data.evaded=true;this.emit('motionConfirmed',target,{motion:'roll',result:'回避成功 / 無敵判定'});}return false;}
    const front=isFrontalAttack(target,attacker);
    if(!critical&&target.type==='balderRapier'&&target.state==='attack'&&target.data.parryStance&&target.time>=target.data.parryOpen&&target.time<target.data.parryClose&&front&&!data.unparryable){
      this.setState(attacker,'parried',1.7,{parriedBy:target.id,counterAttacker:target});this.setState(target,'idle');this.startKnightAttack(target,'riposte');
      this.emit('parry',target);this.hitstop=.065;this.say('敵のパリィ — リポスト反撃');return true;
    }
    if(!critical && target.state==='parry' && target.time>=PARRY.start && target.time<PARRY.end && front && !data.unparryable) {
      this.setState(attacker,'parried',attacker.canRiposte===false?1.2:2.6,{parriedBy:target.id});this.emit('parry',target);this.emit('motionConfirmed',target,{motion:'parry',result:'パリィ成功'});this.hitstop=.065;this.say(attacker.canRiposte===false?'パリィ成功 — 隙に通常攻撃':'パリィ成功  —  RBで致命');return true;
    }
    if(!critical && target.guard && front && !data.unguardable) {
      const s=target.twoHand?{cut:.65,stability:30}:SHIELDS[target.shield];
      target.stamina=Math.max(-50,target.stamina-data.staminaDamage*(1-s.stability/100));target.regenDelay=.65;
      const chip=Math.round(damage(data.ar,target.defense)*(1-s.cut)); target.hp=Math.max(0,target.hp-chip);
      const f=forward(attacker.angle),slide=.35*(1-s.stability/100);target.x+=f.x*slide;target.z+=f.z*slide;
      if(data.guardKnockback){target.x+=f.x*data.guardKnockback;target.z+=f.z*data.guardKnockback;}
      if(target.stamina<=0){this.setState(target,'guardbreak',36/30);this.emit('guardbreak',target);this.say('ガードブレイク');}
      else {target.blockRecoil=.25;this.emit('block',target,{chip});if(target.player)this.emit('motionConfirmed',target,{motion:'guard',result:'ガード成功'});if(!data.continuous&&!attacker.twoHand&&WEAPONS[attacker.weapon].category!=='greatsword')this.setState(attacker,'recoil',.45);}
      this.hitstop=.04;if(target.hp<=0)this.kill(target);return true;
    }
    let amount=damage(data.ar,target.defense*(target.defenseBuff>0?1.5:1));
    if(target.state==='guardbreak' || (target.state==='parried'&&target.canRiposte===false) || (target.state==='roll' && target.time>=target.data.invincible))amount*=1.4;
    if(attacker.buff==='fire')amount+=damage(45,75);
    if(attacker.buff==='lightning'||attacker.buff==='magic')amount+=damage(45,75);
    amount=Math.max(1,Math.round(amount));target.hp=Math.max(0,target.hp-amount);
    target.poise-=data.poise;target.poiseTimer=4;
    const stagger=target.poise<=0;
    if(target.player&&!stagger)this.emit('motionConfirmed',target,{motion:'poise',result:'強靭維持成功 / 動作継続'});
    if(stagger && !critical){this.setState(target,'stagger',data.knockup?.95:data.kind==='jump'?.95:.55);target.poise=target.maxPoise;}
    if(!critical&&data.knockback){const f=forward(attacker.angle);target.x+=f.x*data.knockback;target.z+=f.z*data.knockback;}
    if(!critical&&data.knockup)target.vy=data.knockup;
    target.bleed+=(data.bleed||0);
    if(target.bleed>=100){target.bleed=0;target.hp=Math.max(0,target.hp-Math.round(target.maxHp*.3));this.emit('bleed',target);}
    if(attacker.type==='torch')this.emit('element',target,{element:'fire'});
    if(attacker.statusAttack){const key=attacker.statusAttack;if(key==='bleed')target.bleed+=42;else target[key+'Build']=(target[key+'Build']||0)+42;}
    if(attacker.buff!=='none')this.emit('element',target,{element:attacker.buff});
    this.emit('hit',target,{damage:amount,critical,stagger,from:attacker.id,damageType:data.damageType||'normal'});if(attacker.player)this.emit('motionConfirmed',attacker,{motion:attacker.state==='critical'?attacker.data.kind:attacker.state==='plunge'?'plunge':data.kind||'light',result:critical?(attacker.data.kind==='backstab'?'スタブ成功':'致命命中成功'):'命中成功'});this.hitstop=critical?.067:.035;
    if(target.hp<=0)this.kill(target,attacker.player&&critical&&attacker.state==='critical'&&attacker.data.kind==='riposte');return true;
  }
  kill(a, relock = false) {
    if(a.state==='dead')return;
    this.setState(a,'dead',1.2);this.emit('death',a);
    if(a.player){this.finished=true;this.outcome='defeat';this.emit('defeat',a);}
    else {const reward=a.soulReward??ENEMIES[a.type].souls;this.souls+=reward;this.progression?.earn(reward);this.kills++;if(this.lock===a){this.lock=relock?this.nearestLockTarget():null;if(this.lock)this.emit('lock',this.lock);}if(this.live().length===0&&!this.finished){if(this.waveMode&&this.wave<WAVE_COUNTS.length)this.wavePending=true;else{this.finished=true;this.outcome='victory';this.emit('victory');}}}
  }
  updateActor(a,dt) {
    a.time+=dt;a.walkPhase+=a.speed*dt*3.7;a.blockRecoil=Math.max(0,(a.blockRecoil||0)-dt);
    a.poiseTimer-=dt;if(a.poiseTimer<=0)a.poise=a.maxPoise;
    a.bleed=Math.max(0,a.bleed-dt*2.5);a.regenDelay-=dt;
    for(const key of ['staminaBuff','buffTimer','defenseBuff','ironTimer'])a[key]=Math.max(0,(a[key]||0)-dt);
    if(a.buffTimer<=0)a.buff='none';if(a.ironTimer<=0&&a.basePoise!==undefined){a.maxPoise=a.basePoise;a.poise=Math.min(a.poise,a.maxPoise);delete a.basePoise;}
    for(const key of ['poison','toxic']){const build=key+'Build';a[build]=Math.max(0,(a[build]||0)-dt*2);if(a[build]>=100){a[build]=0;a[key]=45;this.emit('status',a,{status:key});}if(a[key]>0&&a.hp>0&&!this.finished){a[key]=Math.max(0,a[key]-dt);a.hp=Math.max(0,a.hp-dt*(key==='toxic'?9:3));if(a.hp<=0)this.kill(a);}}
    if(a.curseBuild>=100&&a.hp>0&&!this.finished){a.curseBuild=0;a.hp=0;a.cursed=true;this.emit('curse',a);this.kill(a);}
    if(a.bleed>=100&&!this.finished){a.bleed=0;a.hp=Math.max(0,a.hp-a.maxHp*.3);this.emit('bleed',a);if(a.hp<=0)this.kill(a);}
    if(a.hp>0 && a.regenDelay<=0 && ['idle','guard','stagger','parried'].includes(a.state))a.stamina=Math.min(a.maxStamina,a.stamina+(45+(a.staminaRegen||0)+(a.staminaBuff>0?40:0)+(a.ring==='chloranthy'?20:0)-(a.poison>0?15:0))*(a.load>100?.7:a.load>50?.8:1)*(a.guard?.2:1)*dt);
    const d=a.data,t=a.time;
    if(a.player&&a.state==='dead'&&t>1.2&&!d.finished){d.finished=true;this.emit('motionResult',a,{motion:'dead',success:true,reason:'死亡モーション完了'});}
    if(a.state==='attack') {
      validateExecution(a,{phase:'contact'});
      a.angle=attackAngle(a,this.player,t,dt,this.enemyDrill,this.lock);
      const last=Math.max(0,t-dt);
      const rootDelta=attackRoot(d,t)-attackRoot(d,last);
      const f=forward(a.angle);a.x+=f.x*rootDelta;a.z+=f.z*rootDelta;
      if(d.kind==='jump')a.visualJump=Math.sin(clamp(t/(d.windup+d.active),0,1)*Math.PI)*.65;else a.visualJump=0;
      if(d.kind==='jump'&&t>=d.windup+d.active&&!d.landed){d.landed=true;this.emit('land',a,{weight:'heavy'});}
      const contact=attackFrame(d,t);
      if(d.switchToMelee&&t>=d.windup&&!d.switched){d.switched=true;a.ranged=false;a.hasShield=a.rangedModel==='greatbow';validateActorEquipment(a,{phase:'switch'});this.emit('weaponChanged',a,{weapon:a.weapon});}
      if(d.projectile&&t>=d.windup&&!d.fired){d.fired=true;launchProjectile(this,a,d);}
      if(t>=contact.windup && !contact.swung){contact.swung=true;this.emit('swing',a,{heavy:d.kind!=='light'});if(contact.motion==='overhead')this.emit('land',a,{weight:'heavy'});}
      if(!d.projectile&&!d.parryStance&&!d.switchToMelee&&t>=contact.windup && t<contact.windup+contact.active) {
        for(const target of a.player?this.live():[this.player]) {
          if(contact.hit.has(target.id))continue;
          if(attackTouches(a,target,t) && this.hit(a,target,contact))contact.hit.add(target.id);
          if(a.state!=='attack')break;
        }
      }
    } else if(a.state==='roll'||a.state==='backstep') {
      const progress=clamp(t/a.duration,0,1),previous=clamp((t-dt)/a.duration,0,1);
      const curve=x=>1-(1-x)**2.2;
      const amount=(curve(progress)-curve(previous))*d.distance;
      a.x+=d.dir.x*amount;a.z+=d.dir.z*amount;
      if(t>=a.duration*.48&&!d.landed){d.landed=true;this.emit('land',a,{weight:d.rc});}
    } else if(a.state==='kick' && t>.28 && !d.hit) {
      d.hit=true;for(const target of a.player?this.live():[this.player])if(distance(a,target)<1.85&&Math.abs(angleDelta(a.angle,facing(a,target)))<.65){
        if(target.guard){target.stamina=-10;this.setState(target,'guardbreak',1.2);this.emit('guardbreak',target);if(a.player)this.emit('motionConfirmed',a,{motion:'kick',result:'キック／ガード崩し成功'});this.say('ガードブレイク');}
        else{this.setState(target,'stagger',.7);this.emit('kickHit',target);} }
    } else if(a.state==='heal' && t>.565 && !d.healed) {d.healed=true;a.hp=Math.min(a.maxHp,a.hp+(a.estusHeal||300));this.emit('heal',a);this.emit('motionConfirmed',a,{motion:'heal',result:'エスト回復成功'});}
    else if((a.state==='item'||a.state==='cast')&&t>.9&&!d.used){d.used=true;this.applyItem(a,d.item);}
    else if(a.state==='critical' && t>.82 && !d.hit) {
      d.hit=true;const target=d.target;const original=target.state;target.state='stagger';
      this.hit(a,target,{ar:this.weaponAR(a)*(a.twoHand?1.08:1)*(d.kind==='riposte'?2.5:2)*WEAPONS[a.weapon].critical/100*(a.ring==='hornet'?1.3:1),poise:weaponPoise(a.weapon,a.player?(a.weaponLevels?.[a.weapon]||1):1,100),kind:'critical',bleed:0},true);
      if(target.hp>0)target.state=original;
    }
    if(!['idle','guard','dead','plunge'].includes(a.state)&&a.time>=a.duration){this.setState(a,'idle');a.visualJump=0;}
    const ground=this.ground(a.x,a.z);
    if(a.player&&this.testSuspendAir&&a.state==='idle')return;
    if(a.y>ground+.02||a.vy!==0) {
      a.vy-=18*dt;a.y+=a.vy*dt;
      if(a.state==='plunge')for(const target of a.player?this.live():[this.player])if(!d.hit.has(target.id)&&distance(a,target)<1.1&&a.y<target.y+(target.large?4.8:1.7)&&a.y>target.y-.1){this.hit(a,target,{ar:target.large&&d.height>2?target.hp/.9+1:this.weaponAR(a)*(2+d.height*.3),poise:weaponPoise(a.weapon,a.player?(a.weaponLevels?.[a.weapon]||1):1,100),staminaDamage:100,unparryable:true},true);d.hit.add(target.id);if(target.large)this.emit('motionConfirmed',a,{motion:'plunge',result:'頭部落下致命成功'});}
      if(a.y<=ground){a.y=ground;a.vy=0;if(a.state==='plunge'){this.setState(a,'landing',.8);this.emit('plungeLand',a);}else this.emit('land',a,{weight:'medium'});}
    } else a.y=ground;
    a.x=clamp(a.x,-11.5,11.5);a.z=clamp(a.z,-11.5,11.5);
  }
  ground(x,z) { if(x<-7 && z<-3)return 2.4; if(x<-7&&z>=-3&&z<3)return (3-z)/6*2.4; return 0; }
  step(dt,input={move:{x:0,y:0},held:{},pressed:{},released:{}},cameraYaw=Math.PI) {
    if(this.equipmentFault||this.equipmentPaused)return false;
    try{for(const a of [this.player,...this.enemies])if(a.state==='attack')validateExecution(a,{phase:'tick'});}catch(error){this.stopForEquipmentError(error);throw error;}
    if(this.knightDrill?.mode==='preview'||this.enemyDrill?.mode==='preview')return true;
    if(this.hitstop>0){this.hitstop-=dt;return false;}
    this.clock+=dt;this.controls(input,dt,cameraYaw);
    for(const a of this.enemies)this.ai(a,dt);
    for(const a of [this.player,...this.enemies])this.updateActor(a,dt);
    updateProjectiles(this,dt);
    const all=[this.player,...this.enemies].filter(a=>a.hp>0&&!['critical','victim'].includes(a.state));
    for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++) {
      separateActors(all[i],all[j]);
    }
    if(this.wavePending&&!this.finished&&this.player.hp>0)this.spawnWave();
    return true;
  }
}
