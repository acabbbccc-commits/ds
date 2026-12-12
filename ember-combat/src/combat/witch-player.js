import { REFERENCE_ATTACK_SCALE } from '../data/combat-balance.js';
import { WITCH_LOADOUT, ASCENSION_PARRIES, WITCH_TIME_LIMIT } from '../data/witch.js';
import { WITCH_BINDINGS, witchInput, down } from '../core/witch-input.js';
import { readDpad } from '../core/input.js';
import { MagicEffects } from '../render/magic-effects.js';
import { createMagicEmitter } from './magic-emitter.js';
import { createWitch2Model } from '../../models/witch2.js';
import * as THREE from 'three';
import { BOSS_CONFIG, BOSS_PATTERNS, createWitchModel, sweptDistance } from '../../boss.js';
import { applyParryPose } from '../render/parry-motion.js';

const TAU = Math.PI * 2;
const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));
const ease = value => { const x = clamp(value, 0, 1); return x * x * (3 - 2 * x); };
const bearing = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);

const shoulders = [5, 7, 4, 6];
export function createWitchPlayer(context) {
  const { world, scene, input, hud } = context;
  const doc = context.document || globalThis.document;
  let selected = false, previous = new Set(), projectiles = [], cast = null, model;
  const pendingKeys = new Set();
  let pendingParry = false, criticalVisual=null;
  let timeRemaining=WITCH_TIME_LIMIT, timeExpired=false;
  let parryCount=0, goddess=false, modelReferenceHeight=null, normalVitalReference=null;
  let hazards = [];
  const fx = new MagicEffects(THREE, scene.scene);
  fx.root.name = 'witch-player-magic';
  const { emitPattern } = createMagicEmitter({ world, fx, actor: () => world.player, target: aimTarget, projectiles: () => projectiles, hazards: () => hazards });
  let bindings = WITCH_BINDINGS.map(b => ({ ...b }));
  try {
    const saved = JSON.parse(localStorage.getItem('ember-witch-bindings'));
    if (Array.isArray(saved) && WITCH_BINDINGS.every(b => saved.some(s => s.id === b.id && typeof s.key === 'string' && Number.isInteger(s.button) && (s.modifier === null || [3,10,12,13,14,15].includes(s.modifier))))) {
      bindings = saved.map(binding => ({ ...binding, modifier: binding.modifier === 10 ? 3 : binding.modifier }));
      localStorage.setItem('ember-witch-bindings', JSON.stringify(bindings));
    }
  } catch {}
  const meleeBinding=bindings.find(b=>b.id==='scythe');
  const previousR1=bindings.find(b=>b!==meleeBinding&&b.button===5&&b.modifier===null);
  if(meleeBinding&&(meleeBinding.button!==5||meleeBinding.modifier!==null)){
    if(previousR1)Object.assign(previousR1,{button:meleeBinding.button,modifier:meleeBinding.modifier});
    Object.assign(meleeBinding,{button:5,modifier:null});
    try{localStorage.setItem('ember-witch-bindings',JSON.stringify(bindings));}catch{}
  }
  const active = () => !!world.player.witchPlayer;
  const clean = () => {
    endCast();clearCriticalVisual();fx.clear(); hazards = [];
    projectiles = []; cast = null; previous.clear(); pendingKeys.clear(); pendingParry = false;
  };
  const captureKey = event => {
    if (!active() || context.mode !== 'play' || context.patch8_5?.isInputActive() || /INPUT|SELECT|TEXTAREA/.test(event.target?.tagName) || event.repeat) return;
    if (event.code === 'KeyR') pendingParry = true;
    const binding = bindings.find(b => b.key === event.code);
    if (binding) { event.preventDefault(); pendingKeys.add(binding.id); }
  };
  globalThis.addEventListener('keydown', captureKey);
  const worldActions = {}, hudActions = {}, sceneActions = {};
  const hpBar=doc.getElementById('hp-fill').parentElement;
  const staminaBar=doc.getElementById('stamina-fill').parentElement;
  const originalVitalWidths=[hpBar.style.width,staminaBar.style.width];
  function syncVitalWidths(){
    if(active()&&normalVitalReference){
      hpBar.style.width=`${100*world.player.maxHp/normalVitalReference.hp}%`;
      staminaBar.style.width=`${78*world.player.maxStamina/normalVitalReference.stamina}%`;
    }else{
      hpBar.style.width=originalVitalWidths[0];staminaBar.style.width=originalVitalWidths[1];
    }
  }
  hudActions.reset = function(...args){
    const result=this.resetDefault.apply(this,args);syncVitalWidths();
    queueMicrotask(()=>{syncFormGauge();syncTimer();});
    return result;
  };
  const formGauge=doc.createElement('section');
  formGauge.id='witch-form-gauge';formGauge.hidden=true;
  formGauge.style.cssText='position:absolute;top:100px;left:32px;width:min(290px,75vw);padding:10px 12px;background:#17151edf;border:1px solid #ac82ba;color:#eed9ff;font:12px/1.6 sans-serif;pointer-events:none';
  const formLabel=doc.createElement('div'),formProgress=doc.createElement('progress');
  formProgress.max=ASCENSION_PARRIES;formProgress.value=0;formProgress.style.cssText='width:100%;accent-color:#cc91e6';
  formProgress.setAttribute('aria-label','争いの女神への変身・パリィ成功回数');
  formGauge.append(formLabel,formProgress);doc.getElementById('hud').append(formGauge);
  const timerGauge=doc.createElement('section');
  timerGauge.id='witch-time-limit';timerGauge.hidden=true;
  timerGauge.style.cssText='position:absolute;top:168px;left:32px;width:min(290px,75vw);padding:10px 12px;background:#17151edf;border:1px solid #ac82ba;color:#eed9ff;font:12px/1.6 sans-serif;pointer-events:none';
  const timerLabel=doc.createElement('div'),timerProgress=doc.createElement('progress');
  timerProgress.max=WITCH_TIME_LIMIT;timerProgress.value=WITCH_TIME_LIMIT;timerProgress.style.cssText='width:100%;accent-color:#a5dcb0';
  timerProgress.setAttribute('aria-label','魔女モードの残り制限時間（秒）');
  timerGauge.append(timerLabel,timerProgress);doc.getElementById('hud').append(timerGauge);
  function syncTimer(){
    timerGauge.hidden=!active()||!['play','pause'].includes(context.mode);
    timerLabel.textContent=timeExpired?'時間切れ — GAME OVER':`残り ${Math.ceil(timeRemaining)} 秒 / ${WITCH_TIME_LIMIT} 秒`;
    timerProgress.value=timeRemaining;
    timerProgress.style.accentColor=timeRemaining<=10?'#ed7777':timeRemaining<=30?'#e3bc74':'#a5dcb0';
  }
  function syncFormGauge(){
    formGauge.hidden=!active()||!['play','pause'].includes(context.mode);
    formProgress.value=parryCount;formProgress.style.accentColor=goddess?'#63ffe2':'#cc91e6';
    formLabel.textContent=goddess?'争いの女神 エリス · 全攻撃力 ×2':`女神への覚醒 · パリィ ${parryCount} / ${ASCENSION_PARRIES}`;
  }
  function discardModel(){
    if(!model)return;
    const geometries=new Set(),materials=new Set();
    model.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m)materials.add(m);});
    model.removeFromParent();geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());model=null;
  }
  worldActions.emit = function(type,actor=this.player,extra={}){
    const result=this.emitDefault.call(this,type,actor,extra);
    if(type==='parry'&&actor===this.player&&active()&&!this.finished&&!goddess){
      parryCount=Math.min(ASCENSION_PARRIES,parryCount+1);
      if(parryCount===ASCENSION_PARRIES){
        goddess=true;discardModel();
        fx.portal(actor.x,actor.z,0x63ffe2,2);
        this.say('争いの女神 エリスへ覚醒 — 全攻撃力2倍');
        this.emitDefault.call(this,'witchAscended',actor);
      }
      syncFormGauge();
    }
    return result;
  };
  worldActions.hit = function(attacker,target,data,...args){
    const hp=target.hp;
    const result=this.hitDefault.call(this,attacker,target,goddess&&active()&&attacker===this.player?{...data,ar:data.ar*2}:data,...args);
    if(criticalVisual&&attacker===this.player&&args[0]===true&&target.hp<hp){
      const pattern=criticalVisual.pattern;
      fx.ring(target.x,0.08,target.z,pattern.color,pattern.id==='hammer'?2.1:1.3);
      fx.burst(target.x,1.05,target.z,pattern.color,20,2);
      this.emit('witchCriticalImpact',attacker,{kind:pattern.id,target:target.id});
    }
    return result;
  };
  const panel = doc.createElement('fieldset');
  panel.id = 'witch-player-mode';
  panel.innerHTML = '<legend>プレイヤーモード</legend><label><input type="radio" name="witch-player" value="normal" checked> 通常プレイヤー</label> <label><input type="radio" name="witch-player" value="witch"> 蝕みの魔女</label><details><summary>魔女の操作割り当て（全10攻撃）</summary><p>武器・盾なし。R / L2：パリィ、R1：近接攻撃・致命。ゲージ表示中はL2で攻撃・詠唱をキャンセルしてパリィ優先。△ / Y・十字↑を押しながら肩ボタンで追加攻撃。回避入力はボスと同じ長距離ワープ。設定は自動保存。</p><div class="witch-bindings"></div></details>';
  panel.style.cssText = 'margin:12px 0;padding:10px;border:1px solid #89709f;color:#dfcdeb;font-size:12px';
  panel.querySelector('details').style.cssText = 'max-height:220px;overflow:auto;margin-top:8px';
  const save = () => { try { localStorage.setItem('ember-witch-bindings', JSON.stringify(bindings)); } catch {} };
  const rows = panel.querySelector('.witch-bindings');
  for (const binding of bindings) {
    const row = doc.createElement('div');
    row.style.cssText = 'display:flex;gap:6px;align-items:center;margin:6px 0;flex-wrap:wrap';
    const label = doc.createElement('span');
    label.textContent = BOSS_PATTERNS.find(p => p.id === binding.id).name;
    label.style.width = '112px';
    const key = doc.createElement('button');
    key.type = 'button'; key.textContent = binding.key;
    key.setAttribute('aria-label', label.textContent + ' キー割り当て');
    key.addEventListener('click', () => { key.textContent = 'キーを入力'; key.focus(); });
    key.addEventListener('keydown', event => {
      event.preventDefault(); event.stopPropagation();
      if (event.code === 'Escape') { key.textContent = binding.key; return; }
      if (['KeyW','KeyA','KeyS','KeyD','Tab','Space','KeyR','Escape','KeyE','KeyH','Enter','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.code)) { key.textContent = '共通操作に使用中'; return; }
      const other = bindings.find(b => b !== binding && b.key === event.code);
      if (other) { other.key = binding.key; rows.querySelector(`[data-key="${other.id}"]`).textContent = other.key; }
      binding.key = event.code; key.textContent = binding.key; input.clear(); save();
    });
    key.dataset.key = binding.id;
    const button = doc.createElement('select'), modifier = doc.createElement('select');
    for (const [value, text] of [[5,'R1 / RB'],[7,'R2 / RT'],[4,'L1 / LB'],[6,'L2 / LT']]) button.add(new Option(text, value));
    for (const [value, text] of [['','単独'],[3,'△ / Y +'],[12,'十字↑ +'],[13,'十字↓ +'],[14,'十字← +'],[15,'十字→ +']]) modifier.add(new Option(text, value));
    button.value = String(binding.button); modifier.value = binding.modifier === null ? '' : String(binding.modifier);
    button.setAttribute('aria-label', label.textContent + ' 肩ボタン'); modifier.setAttribute('aria-label', label.textContent + ' 同時押し');
    const change = () => {
      const next = { button: Number(button.value), modifier: modifier.value === '' ? null : Number(modifier.value) };
      const other = bindings.find(b => b !== binding && b.button === next.button && b.modifier === next.modifier);
      if (other) {
        const old = { button: binding.button, modifier: binding.modifier };
        Object.assign(other, old);
        const selects = rows.querySelector(`[data-row="${other.id}"]`).querySelectorAll('select');
        selects[0].value = String(old.button); selects[1].value = old.modifier === null ? '' : String(old.modifier);
      }
      Object.assign(binding, next); save();
    };
    button.addEventListener('change', change); modifier.addEventListener('change', change);
    row.dataset.row = binding.id; row.append(label, key, modifier, button); rows.append(row);
  }
  panel.addEventListener('change', () => { selected = panel.querySelector('[value="witch"]').checked; });
  doc.getElementById('start-button').parentElement.before(panel);
  worldActions.reset = function(...args) {
    clean();timeRemaining=WITCH_TIME_LIMIT;timeExpired=false;parryCount=0;goddess=false;discardModel();modelReferenceHeight=null;
    const result = this.resetDefault.apply(this, args);
    selected=panel.querySelector('[name="witch-player"][value="witch"]').checked;
    const useWitch = selected && this.options.mode !== 'npcTeamBattle';
    this.player.witchPlayer = useWitch;
    normalVitalReference={hp:this.player.maxHp,stamina:this.player.maxStamina};
    if (useWitch) {
      this.player.hasShield = false; this.player.twoHand = false;
      this.player.maxHp *= WITCH_LOADOUT.hpMultiplier;
      this.player.hp = this.player.maxHp;
      this.player.maxStamina *= WITCH_LOADOUT.staminaMultiplier;
      this.player.stamina = this.player.maxStamina;
      this.rangedParryState.baseMaxStamina = this.player.maxStamina;
      this.staminaState.observe();
    }
    return result;
  };
  worldActions.equip = function(actor, changes) {
    if (actor.witchPlayer && !WITCH_LOADOUT.equipmentEnabled && ('weapon' in changes || 'shield' in changes)) return false;
    const fraction = actor.maxHp > 0 ? actor.hp / actor.maxHp : 0;
    const result = this.equipDefault.call(this, actor, changes);
    if(result && actor.witchPlayer && changes.armorSet && this.progression?.stats){
      actor.maxHp *= WITCH_LOADOUT.hpMultiplier;
      actor.maxStamina *= WITCH_LOADOUT.staminaMultiplier;
      this.rangedParryState.baseMaxStamina *= WITCH_LOADOUT.staminaMultiplier;
      actor.hp = actor.maxHp * fraction;
      actor.stamina = Math.min(actor.stamina,actor.maxStamina);
      normalVitalReference={hp:actor.maxHp/WITCH_LOADOUT.hpMultiplier,stamina:this.rangedParryState.baseMaxStamina/WITCH_LOADOUT.staminaMultiplier};
      this.staminaState.observe();
    }
    return result;
  };
  worldActions.weaponAR = function(actor) { return actor.witchPlayer ? Math.ceil(WITCH_LOADOUT.criticalAR * REFERENCE_ATTACK_SCALE) : this.weaponARDefault.call(this, actor); };
  worldActions.startRoll = function(actor,direction){
    if(actor!==this.player||!actor.witchPlayer)return this.startRollDefault.call(this,actor,direction);
    if(this.finished||this.staminaState.blocked(actor,'startRoll')||!this.available(actor))return false;
    const length=Math.hypot(direction?.x||0,direction?.z||0);
    const dx=length<0.15?-Math.sin(actor.angle):direction.x/length;
    const dz=length<0.15?-Math.cos(actor.angle):direction.z/length;
    const aim=Math.atan2(dx,dz),distance=BOSS_CONFIG.warpDistance;
    const destination=Array.from({length:24},(_,i)=>{
      const angle=aim+i*TAU/24;
      return {x:actor.x+Math.sin(angle)*distance,z:actor.z+Math.cos(angle)*distance,score:Math.cos(angle-aim)};
    }).filter(point=>Math.abs(point.x)<=10.5&&Math.abs(point.z)<=10.5&&Number.isFinite(this.ground(point.x,point.z))&&this.live().every(enemy=>Math.hypot(enemy.x-point.x,enemy.z-point.z)>=1.3))
      .sort((a,b)=>b.score-a.score)[0];
    if(!destination){this.emit('actionRejected',actor,{reason:'安全なワープ先がありません'});return false;}
    if(!this.spend(actor,20))return false;
    endCast();
    const from={x:actor.x,y:actor.y,z:actor.z};
    fx.portal(from.x,from.z,9791720);
    fx.portal(destination.x,destination.z,12296447,1.2);
    Object.assign(actor,{x:destination.x,z:destination.z,y:this.ground(destination.x,destination.z),vy:0,speed:0,visualJump:0,guard:false});
    if(this.lock?.hp>0)actor.angle=bearing(actor,this.lock);
    this.setState(actor,'witchWarp',0.32,{from,destination:{x:actor.x,z:actor.z},distance});
    this.emit('witchWarp',actor,{from,distance});
    this.staminaState.observe();return true;
  };
  worldActions.invulnerable = function(actor,...args){
    return actor===this.player&&actor.witchPlayer&&actor.hp>0&&actor.state==='witchWarp'&&actor.time<actor.duration||this.invulnerableDefault.call(this,actor,...args);
  };
  function clearCriticalVisual(){
    for(const effect of criticalVisual?.effects||[])effect.group.removeFromParent();
    criticalVisual=null;
  }
  worldActions.startCritical = function(actor,target,kind,magicId='scythe'){
    const result=this.startCriticalDefault.call(this,actor,target,kind);
    if(result&&actor===this.player&&actor.witchPlayer){
      endCast();clearCriticalVisual();
      const pattern=BOSS_PATTERNS.find(p=>p.id===magicId&&p.parryable)||BOSS_PATTERNS[7];
      const patterns=[pattern];
      if(goddess)patterns.push(BOSS_PATTERNS.find(p=>p.id==={scythe:'lance',lance:'hammer',hammer:'scythe'}[pattern.id]));
      criticalVisual={pattern,data:actor.data,effects:patterns.map(p=>{
        const effect=fx.melee(p,actor);effect.pattern=p;effect.group.name='witch-critical-'+p.id;return effect;
      })};
      syncCriticalVisual();
    }
    return result;
  };
  worldActions.setState = function(actor,state,...args){
    if(actor===this.player&&state!=='critical')clearCriticalVisual();
    return this.setStateDefault.call(this,actor,state,...args);
  };
  function syncCriticalVisual(){
    const p=world.player;
    if(!criticalVisual)return;
    if(!active()||p.state!=='critical'||p.data!==criticalVisual.data){clearCriticalVisual();return;}
    const prepare=ease(p.time/0.65),swing=ease((p.time-0.65)/0.17);
    const remaining=1-ease((p.time-0.92)/0.65);
    for(const {group,core,glow,pattern} of criticalVisual.effects){
      group.position.set(p.x,p.y+1.1,p.z);group.rotation.set(0,p.angle,0);group.scale.setScalar(remaining);
      group.visible=remaining>0;
      if(pattern.id==='scythe'){
        core.rotation.set(Math.PI/2,0,-1.15+2.3*swing);core.scale.setScalar(0.4+0.6*prepare);core.position.set(0,0.15,0.2);
        glow.position.set(Math.sin(1.15-2.3*swing)*1.5,0,1.3);
      }else if(pattern.id==='lance'){
        core.rotation.x=Math.PI/2;core.position.set(0,0.1,0.6+swing*1.1);core.scale.setScalar(0.25+0.75*prepare);glow.position.copy(core.position);
      }else{
        core.scale.set(1.4*prepare,0.75*prepare,prepare);core.position.set(0,1.65*(1-swing),0.6+swing*1.9);core.rotation.z=p.time*1.8;glow.position.copy(core.position);
      }
    }
  }
  function startSpell(id) {
    const p = world.player, pattern = BOSS_PATTERNS.find(p => p.id === id);
    if (!pattern || world.finished || world.comboState.session || !world.available(p) || world.staminaState.isStunned(p)) return false;
    if (pattern.parryable) {
      const target = world.riposteState.attackTarget(p, 'light');
      if (target) return world.startCritical(p, target, 'riposte',pattern.id);
    }
    if (!world.spend(p, pattern.parryable ? 18 : 28)) return false;
    endCast();
    if (world.lock) p.angle = Math.atan2(world.lock.x - p.x, world.lock.z - p.z);
    world.setState(p, 'witchCast', pattern.parryable ? pattern.windup + pattern.active + 0.55 : pattern.duration, { windup: pattern.windup });
    cast = { pattern, actor: p, time: 0, castWindup: pattern.windup, fired: 0, aim: p.angle, hits: new Set() };
    cast.companions=[];
    if(goddess&&!pattern.parryable){
      for(const auxiliary of BOSS_PATTERNS.filter(a=>['thunder','prism'].includes(a.id)&&a.id!==pattern.id)){
        cast.companions.push({pattern:auxiliary,time:0,castWindup:auxiliary.windup,fired:0,aim:p.angle});
        fx.castGlyph(auxiliary,p);
      }
      p.duration=Math.max(p.duration,...cast.companions.map(c=>c.pattern.duration));
    }
    if(goddess&&pattern.parryable){
      const extraId={scythe:'lance',lance:'hammer',hammer:'scythe'}[id];
      cast.extraMelee=BOSS_PATTERNS.find(a=>a.id===extraId);
      cast.extraEffect=fx.melee(cast.extraMelee,p);
      cast.extraEffect.group.name='witch-simultaneous-'+extraId;
      cast.extraEffect.group.visible=false;
    }
    if (!pattern.parryable) fx.castGlyph(pattern, p);
    world.emit('attackStart', p, { kind: id, label: pattern.name });
    return true;
  }
  worldActions.startAttack = function(actor, kind) {
    if (!actor.witchPlayer) return this.startAttackDefault.call(this, actor, kind);
    return startSpell(kind === 'heavy' ? 'lance' : 'scythe');
  };
  worldActions.controls = function(frame, dt, yaw) {
    if (!active()) return this.controlsDefault.call(this, frame, dt, yaw);
    const pressed = { ...frame.pressed }, held = { ...frame.held }, released = { ...frame.released };
    for (const action of ['light','heavy','guard','stance','weaponNext','shieldNext','armorNext']) { delete pressed[action]; delete held[action]; delete released[action]; }
    const ids = [...new Set([...witchInput(input.keys, input.pad, bindings), ...pendingKeys])];
    pendingKeys.clear();
    const shoulderUsed = shoulders.some(i => down(input.pad, i));
    const modifierUsed = down(input.pad,3) || !!input.pad && Object.values(readDpad(input.pad)).some(Boolean);
    if (shoulderUsed || modifierUsed || bindings.some(b => input.keys.has(b.key))) { delete pressed.parry; delete held.parry; }
    if (input.keys.has('KeyR') && !previous.has('parry') || down(input.pad, 6) && !modifierUsed && !bindings.some(b => b.button === 6 && b.modifier === null) && !previous.has('parry')) pressed.parry = true;
    if (pendingParry) { pressed.parry = true; pendingParry = false; }
    const gaugeVisible=hud.parryGauge.options.parryGauge!==false&&!hud.parryGauge.el.hidden;
    if(gaugeVisible&&down(input.pad,6)&&!previous.has('l2'))pressed.parry=true;
    if (this.comboState.session?.phase === 'executing') {
      delete pressed.parry;
      delete held.parry;
    }
    if(pressed.parry){
      ids.length=0;
      if(gaugeVisible&&['witchCast','attack','kick'].includes(this.player.state)){
        endCast();this.buffer=null;this.attackHolds={};pendingKeys.clear();
        this.player.guard=false;this.player.speed=0;
        this.setState(this.player,'idle');
        this.emit('attackCancelled',this.player,{reason:'parryPriority'});
      }
    }
    const result = this.controlsDefault.call(this, { ...frame, pressed, held, released }, dt, yaw);
    for (const id of ids) if (!previous.has(id)) { startSpell(id); break; }
    previous = new Set([...witchInput(input.keys,input.pad,bindings), ...(down(input.pad,6)?['l2']:[]), ...(input.keys.has('KeyR') || down(input.pad, 6) && !modifierUsed ? ['parry'] : [])]);
    this.player.hasShield = false; this.player.twoHand = false;
    return result;
  };
  function aimTarget() {
    return world.lock?.hp > 0 ? world.lock : world.live().sort((a,b)=>Math.hypot(a.x-world.player.x,a.z-world.player.z)-Math.hypot(b.x-world.player.x,b.z-world.player.z))[0] || { x:world.player.x+Math.sin(world.player.angle)*5,z:world.player.z+Math.cos(world.player.angle)*5 };
  }
  function endCast() {
    for(const casting of [cast,...(cast?.companions||[])])for(const portal of casting?.portalPoints||[])portal.mesh.removeFromParent();
    cast?.extraEffect?.group.removeFromParent();
    cast=null;
  }
  function hit(pattern, target, origin) {
    const player = world.player, position = { x: player.x, z: player.z, angle: player.angle };
    Object.assign(player, { x: origin.x, z: origin.z, angle: Math.atan2(target.x-origin.x,target.z-origin.z) });
    try { world.hit(player, target,
      { staminaDamage: 24, kind: pattern.parryable ? 'light' : 'magic', ar: pattern.parryable ? WITCH_LOADOUT.meleeAR * pattern.ar / 470 : pattern.ar * 0.32, poise: pattern.parryable ? 35 : 8, unparryable: !pattern.parryable, continuous: true, element: 'magic' }); } finally { Object.assign(player, position); }
  }
  worldActions.stepCombat = function(dt, ...args) {
    const before = this.clock, result = this.stepDefault.call(this, dt, ...args);
    if (!active() || this.clock === before) return result;
    if(criticalVisual&&this.player.state==='critical'&&this.player.time>=0.65&&!criticalVisual.sounded){
      criticalVisual.sounded=true;
      for(const effect of criticalVisual.effects)this.emit('bossAttack',this.player,{pattern:effect.pattern.id});
    }
    if(this.finished){
      if(criticalVisual&&this.player.state==='critical'){
        endCast();projectiles.forEach(p=>p.mesh.removeFromParent());hazards.forEach(h=>h.mesh.removeFromParent());
        projectiles=[];hazards=[];fx.update(dt);return result;
      }
      clean();return result;
    }
    fx.update(dt);
    if (cast && this.player.state !== 'witchCast') endCast();
    if (cast) {
      const c = cast, p = c.pattern; c.time += dt;
      const t = c.time - p.windup;
      if (t >= 0) {
        if (p.parryable) {
          if(!c.sounded){
            c.sounded=true;
            for(const attack of [p,c.extraMelee].filter(Boolean))this.emit('bossAttack',this.player,{pattern:attack.id});
          }
          if(c.extraEffect){
            const {group,core,glow}=c.extraEffect,attack=c.extraMelee;group.visible=true;
            const swing=ease(t/p.active),prepare=ease(c.time/p.windup);
            group.position.set(this.player.x,1.1,this.player.z);group.rotation.set(0,this.player.angle,0);
            group.scale.setScalar(t>p.active?1-ease((t-p.active)/0.45):1);
            if(attack.id==='scythe'){core.rotation.set(Math.PI/2,0,-1.15+2.3*swing);core.scale.setScalar(0.4+0.6*prepare);core.position.set(0,0.15,0.2);}
            else if(attack.id==='lance'){core.rotation.x=Math.PI/2;core.position.set(0,0.1,0.6+swing*1.1);core.scale.setScalar(0.25+0.75*prepare);}
            else{core.scale.set(1.4*prepare,0.75*prepare,prepare);core.position.set(0,1.65*(1-swing),0.6+swing*1.9);core.rotation.z=c.time*1.8;}
            glow.position.copy(core.position);
          }
          if(t<=p.active)for(const attack of [p,c.extraMelee].filter(Boolean))for(const enemy of this.live()){
            const key=attack.id+':'+enemy.id;
            const gap=Math.hypot(enemy.x-this.player.x,enemy.z-this.player.z);
            const angle=Math.atan2(enemy.x-this.player.x,enemy.z-this.player.z)-c.aim;
            if(this.player.state==='witchCast'&&!c.hits.has(key)&&gap<(attack.id==='lance'?3.3:2.7)&&Math.cos(angle)>(attack.id==='scythe'?0:0.65)){
              c.hits.add(key);hit(attack,enemy,this.player);
              if(attack===c.extraMelee)this.emit('witchExtraMelee',this.player,{kind:attack.id});
            }
          }
        } else {
          emitPattern(c);
        }
      }
      for(const auxiliary of c.companions){auxiliary.time=c.time;emitPattern(auxiliary);}
    }
    projectiles = projectiles.filter(p => {
      const ax=p.x, az=p.z;
      p.x+=p.vx*p.speed*dt;p.z+=p.vz*p.speed*dt;p.life-=dt;
      const target=this.live().find(e=>Math.abs(e.y)<0.9&&sweptDistance(e.x,e.z,ax,az,p.x,p.z)<p.radius+0.34&&this.lineOfSight({x:ax,z:az},e));
      if(target){hit(p.pattern,target,{x:ax-p.vx*0.5,z:az-p.vz*0.5});fx.burst(p.x,1.05,p.z,p.color,4,0.6);}
      if(target||p.life<=0||Math.abs(p.x)>13.2||Math.abs(p.z)>13.2){p.mesh.removeFromParent();return false;}
      p.mesh.position.set(p.x,1,p.z);
      if(p.pattern.id==='astral')p.mesh.children[0].rotation.z+=dt*5;
      return true;
    });
    hazards=hazards.filter(h=>{
      h.time+=dt;h.mesh.rotation.y=h.time*1.8;h.mesh.scale.setScalar(0.85+0.15*Math.sin(h.time*24));
      if(h.time<h.delay)return true;
      if(h.audible)this.emit('bossAttack',this.player,{pattern:h.pattern.id});
      fx.lightning(h.x,h.z,h.pattern.color);
      for(const enemy of this.live())if(Math.hypot(enemy.x-h.x,enemy.z-h.z)<h.radius+0.32&&enemy.y<0.9)hit(h.pattern,enemy,h);
      h.mesh.removeFromParent();return false;
    });
    return result;
  };
  sceneActions.update = function(...args) {
    if (active()) {
      if (!model) {
        model=goddess?createWitch2Model({THREE}):createWitchModel({THREE});
        const rig=this.rigs.find(r=>r.actor===world.player);
        if(rig) {
          rig.root.updateMatrixWorld(true);
          const bounds=new THREE.Box3();
          const excluded=new Set([rig.weapon,rig.shield,rig.shieldBack,rig.flask]);
          rig.root.traverse(object=>{
            if(!object.isMesh)return;
            for(let parent=object;parent;parent=parent.parent)if(excluded.has(parent))return;
            object.geometry.computeBoundingBox();
            bounds.union(object.geometry.boundingBox.clone().applyMatrix4(object.matrixWorld));
          });
          const witchBounds=new THREE.Box3().setFromObject(model);
          modelReferenceHeight ??= bounds.getSize(new THREE.Vector3()).y;
          const scale=modelReferenceHeight/witchBounds.getSize(new THREE.Vector3()).y;
          if(Number.isFinite(scale)&&scale>0)model.scale.setScalar(scale);
          model.position.y=-witchBounds.min.y*model.scale.y;
          model.userData.groundOffset=model.position.y;
          model.userData.referenceHeight=modelReferenceHeight;
          model.userData.baseScale=model.scale.y;
        }
        model.name='witch-player-witch';this.scene.add(model);
      }
      for (const rig of this.rigs) if (rig.actor === world.player) rig.root.visible=false;
      model.scale.setScalar((model.userData.baseScale||1)*(world.player.state==='witchWarp'?0.25+0.75*clamp(world.player.time/0.32,0,1):1));
      model.visible=true; model.position.set(world.player.x,(world.player.y||0)+(model.userData.groundOffset||0),world.player.z); model.rotation.y=world.player.angle;
      model.userData.update(world.clock,world.player,{stage:cast||criticalVisual?'cast':'idle'});
      const pose=model.userData.parryRig;
      pose.spine.rotation.y=0;pose.lArm.rotation.y=0;pose.lArm.rotation.z=0;pose.lElbow.rotation.x=0;
      if(world.player.state==='parry')applyParryPose(pose,world.player.time);
      const combo = world.comboState.session;
      if (world.player.state === 'attack' && world.player.data.comboExecution && combo) {
        const player = world.player;
        const window = player.data.windows?.findLast(frame => player.time >= (frame.poseStart || 0));
        const progress = window ? (player.time - window.poseStart) / (window.windup - window.poseStart + window.active + window.recovery) :
          combo.strikeElapsed / combo.currentStrikeDuration;
        const t = clamp(progress, 0, 1);
        const swing = Math.sin(t * Math.PI);
        pose.spine.rotation.y = Math.sin((t - 0.45) * Math.PI) * swing * 0.8;
        pose.lArm.rotation.x = -1.8 * swing;
        pose.lArm.rotation.z = (combo.attacks[combo.strike - 1] === 'heavy' ? 0.2 : 1) * swing;
        pose.lElbow.rotation.x = -0.6 * swing;
      }
      if(criticalVisual){
        const prepare=ease(world.player.time/0.65),swing=ease((world.player.time-0.65)/0.17);
        pose.lArm.rotation.set(-1.2*prepare,-0.35+0.7*swing,0.2*prepare);
        pose.lElbow.rotation.x=-0.45*prepare;
        pose.spine.rotation.x=-0.12*prepare+0.2*swing;
        pose.spine.rotation.y=criticalVisual.pattern.id==='scythe'?-0.4*prepare+0.8*swing:0;
      }
      syncCriticalVisual();
    } else if (model) model.visible=false;
    return this.updateDefault.apply(this,args);
  };
  hudActions.update = function(...args) {
    const result=this.updateDefault.apply(this,args);
    syncFormGauge();syncVitalWidths();syncTimer();
    if (active()) {
      if(!hud.parryGauge.el.hidden&&['witchCast','attack','kick'].includes(world.player.state)){
        hud.parryGauge.el.classList.remove('busy');
        hud.parryGauge.label.textContent='攻撃キャンセル・パリィ';
        hud.parryGauge.hint.textContent='L2 / R で攻撃を中断してパリィ';
      }
      doc.getElementById('weapon-name').textContent=goddess?'争いの女神 · 全攻撃力 ×2':'蝕みの魔女 · 装備なし';
      doc.getElementById('stance-label').textContent=goddess?'争いの女神':'魔女';
      doc.getElementById('roll-label').textContent='装備なし';
      doc.getElementById('shield-name').textContent='素手パリィ · R / L2';
      for (const id of ['weapon-icon','shield-icon']) doc.getElementById(id).style.visibility='hidden';
    } else for (const id of ['weapon-icon','shield-icon']) doc.getElementById(id).style.visibility='';
    return result;
  };
  const guide=doc.getElementById('controls-dialog');
  const witchGuide=doc.createElement('section');
  witchGuide.id='witch-controls-guide';witchGuide.hidden=true;
  const standardGuide=[guide.querySelector('.controls-grid'),guide.querySelector('.controls-grid + p'),guide.querySelector('.tactic')].filter(Boolean);
  guide.querySelector('.dialog-heading').after(witchGuide);
  function refreshGuide() {
    const witch=context.mode==='title'?selected:active();
    witchGuide.hidden=!witch;
    standardGuide.forEach(element=>{element.hidden=witch;element.style.display=witch?'none':'';});
    if(!witch)return;
    witchGuide.replaceChildren();
    const heading=doc.createElement('h3');heading.textContent='蝕みの魔女 · 全10攻撃の現在の割り当て';
    const table=doc.createElement('table');table.style.cssText='width:100%;border-collapse:collapse;font-size:12px';
    const header=doc.createElement('tr');
    for(const label of ['魔法・近接攻撃','キーボード','ゲームパッド']){const cell=doc.createElement('th');cell.textContent=label;header.append(cell);}table.append(header);
    const buttons={4:'L1 / LB',5:'R1 / RB',6:'L2 / LT',7:'R2 / RT'};
    const modifiers={3:'△ / Y',12:'十字↑',13:'十字↓',14:'十字←',15:'十字→'};
    for(const pattern of BOSS_PATTERNS){
      const binding=bindings.find(b=>b.id===pattern.id),row=doc.createElement('tr');row.dataset.attack=pattern.id;
      for(const text of [pattern.name,binding?binding.key.replace(/^Key|^Digit/,''):'未割り当て',binding?(binding.modifier===null?'':modifiers[binding.modifier]+' + ')+buttons[binding.button]:'未割り当て']){
        const cell=doc.createElement('td');cell.textContent=text;cell.style.cssText='padding:8px 4px;border-bottom:1px solid #89709f55';row.append(cell);
      }table.append(row);
    }
    const common=doc.createElement('p');
    common.style.cssText='font-size:12px;line-height:1.8';
    common.textContent='移動：WASD / 左スティック · カメラ：矢印 / 右スティック · ロック：Tab / R3 · 長距離ワープ・ダッシュ：Space / B・○ · 回復：E / X・□ · パリィ：R / 単独L2（攻撃に割り当てた場合はR） · メニュー：Esc / MENU · この操作表：H / SELECT・VIEW。ゲージ表示中はL2（Rも可）で攻撃・詠唱をキャンセルしてパリィ優先。R1は月華の魔鎌、パリィ成功後はR1または近接3攻撃で致命。武器・盾の切替と両手持ちは使用しません。戦闘全体の制限時間は90秒。時間内にクリアできないとHP0でゲームオーバー。パリィ3回で争いの女神へ変身。変身後は全攻撃力2倍、遠距離に星座・虹光を自動追加、近接には別の近接攻撃が同時発動します。';
    witchGuide.append(heading,table,common);
  }
  
  worldActions.step = function(dt,...args){
    const counting=active()&&context.mode==='play'&&!context.patch9?.choosing&&!this.finished&&!this.equipmentPaused&&!this.equipmentFault&&this.enemyDrill?.mode!=='preview'&&this.knightDrill?.mode!=='preview';
    const result=worldActions.stepCombat.call(this,dt,...args);
    if(counting){
      timeRemaining=Math.max(0,timeRemaining-Math.max(0,dt));
      if(timeRemaining<1e-8)timeRemaining=0;
      if(timeRemaining===0&&!this.finished&&!timeExpired){
        timeExpired=true;this.player.hp=0;this.buffer=null;this.attackHolds={};
        clean();this.emit('witchTimeout',this.player);this.kill(this.player);this.say('制限時間終了 — GAME OVER');
      }
      syncTimer();
    }
    return result;
  };
  const controller = { world: worldActions, hud: hudActions, scene: sceneActions, refreshGuide, startSpell, get timeLimit() { return {remaining:timeRemaining,expired:timeExpired}; }, get form() { return {parries:parryCount,goddess}; }, get bindings() { return bindings; }, dispose() { globalThis.removeEventListener('keydown', captureKey); clean(); fx.dispose(); world.witchMode = null; hud.witchMode = null; scene.witchMode = null; panel.remove(); hpBar.style.width=originalVitalWidths[0];staminaBar.style.width=originalVitalWidths[1]; formGauge.remove(); timerGauge.remove(); witchGuide.remove(); standardGuide.forEach(e=>{e.hidden=false;e.style.display='';}); discardModel(); } };
  world.witchMode = worldActions; hud.witchMode = hudActions; scene.witchMode = sceneActions;
  return controller;
}
