import { createWitch2Model } from './models/witch2.js';
import * as THREE from 'three';
import { BOSS_CONFIG, BOSS_PATTERNS, createWitchModel, sweptDistance } from './boss.js';
import { installMethodLayer } from './src/core/method-layers.js';
import { readDpad } from './src/core/input.js';
import { applyParryPose } from './src/render/parry-motion.js';

const TAU = Math.PI * 2;
const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));
const ease = value => { const x = clamp(value, 0, 1); return x * x * (3 - 2 * x); };
const bearing = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);

class PlayerWitchMagicEffects {
  constructor(THREE, scene) {
    this.T = THREE;
    this.root = new THREE.Group();
    this.root.name = 'boss-magic';
    scene.add(this.root);
    this.fleeting = [];
    this.materials = new Map();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const context = canvas.getContext('2d');
    const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, '#fff');
    gradient.addColorStop(0.18, '#fffe');
    gradient.addColorStop(0.45, '#fff5');
    gradient.addColorStop(1, '#fff0');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
    this.texture = new THREE.CanvasTexture(canvas);
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5;
      const r = i % 2 ? 0.45 : 1;
      if (!i) {
        star.moveTo(Math.sin(a) * r, Math.cos(a) * r);
      } else {
        star.lineTo(Math.sin(a) * r, Math.cos(a) * r);
      }
    }
    star.closePath();
    this.geometries = {
      star: new THREE.ShapeGeometry(star),
      flame: new THREE.SphereGeometry(1, 8, 6),
      needle: new THREE.ConeGeometry(1, 2, 5),
      ring: new THREE.TorusGeometry(0.8, 0.19, 5, 14),
      crystal: new THREE.OctahedronGeometry(1),
      prism: new THREE.BoxGeometry(0.7, 0.7, 3.5),
      circle: new THREE.TorusGeometry(1, 0.018, 4, 64),
      beam: new THREE.CylinderGeometry(1, 1, 1, 7),
      hammer: new THREE.BoxGeometry(1, 1, 1),
      lance: new THREE.ConeGeometry(0.13, 2.9, 6),
      crescent: new THREE.TorusGeometry(2.2, 0.13, 5, 48, Math.PI * 0.85)
    };
  }
  material(color, glow = false, opacity = 1) {
    const key = `${ color }/${ glow }/${ opacity }`;
    if (!this.materials.has(key)) {
      const T = this.T;
      const options = {
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        toneMapped: false,
        blending: T.AdditiveBlending
      };
      this.materials.set(key, glow ? new T.SpriteMaterial({
        ...options,
        map: this.texture
      }) : new T.MeshBasicMaterial({
        ...options,
        side: T.DoubleSide
      }));
    }
    return this.materials.get(key);
  }
  mesh(shape, color) {
    return new this.T.Mesh(this.geometries[shape], this.material(color));
  }
  glow(parent, color, size) {
    const sprite = new this.T.Sprite(this.material(color, true, 0.65));
    sprite.scale.setScalar(size);
    parent.add(sprite);
    return sprite;
  }
  bolt(pattern, color = pattern.color) {
    const group = new this.T.Group();
    const shape = pattern.shape === 'lightning' ? 'star' : pattern.shape;
    const core = this.mesh(shape, color);
    group.add(core);
    if (shape === 'needle') {
      core.scale.set(0.12, 0.48, 0.12);
      core.rotation.x = Math.PI / 2;
    } else if (shape === 'prism') {
      core.scale.setScalar(0.15);
    } else if (shape === 'flame') {
      core.scale.set(0.18, 0.16, 0.36);
    } else {
      core.scale.setScalar(shape === 'ring' ? 0.24 : 0.2);
    }
    const tail = new this.T.Mesh(this.geometries.beam, this.material(color, false, 0.3));
    tail.rotation.x = Math.PI / 2;
    tail.position.z = -0.48;
    tail.scale.set(shape === 'flame' ? 0.07 : 0.025, shape === 'prism' ? 1.2 : 0.7, 0.025);
    group.add(tail);
    this.glow(group, color, shape === 'needle' ? 0.7 : 1);
    this.root.add(group);
    return group;
  }
  effect(group, life, update) {
    if (this.fleeting.length >= BOSS_CONFIG.effectLimit) {
      this.fleeting.shift().group.removeFromParent();
    }
    this.root.add(group);
    this.fleeting.push({
      group,
      life,
      max: life,
      update
    });
    return group;
  }
  ring(x, y, z, color, size = 1, life = 0.65, horizontal = true) {
    const ring = this.mesh('circle', color);
    ring.position.set(x, y, z);
    if (horizontal) {
      ring.rotation.x = -Math.PI / 2;
    }
    return this.effect(ring, life, progress => {
      ring.scale.setScalar(size * (0.35 + progress * 1.8));
      ring.visible = progress < 0.94;
    });
  }
  burst(x, y, z, color, count = 12, radius = 1.5) {
    const group = new this.T.Group();
    group.position.set(x, y, z);
    for (let i = 0; i < count; i++) {
      const shard = this.mesh('crystal', color);
      const a = i * 2.39996;
      shard.userData.direction = new this.T.Vector3(Math.cos(a), i % 5 * 0.27 - 0.25, Math.sin(a));
      group.add(shard);
    }
    this.glow(group, color, radius * 2);
    return this.effect(group, 0.65, progress => {
      for (const shard of group.children) {
        if (shard.isMesh) {
          shard.position.copy(shard.userData.direction).multiplyScalar(radius * progress);
          shard.scale.setScalar(0.1 * (1 - progress));
          shard.rotation.y = progress * 8;
        }
      }
      group.children.at(-1).scale.setScalar(radius * 2 * (1 - progress));
    });
  }
  portal(x, z, color, size = 1) {
    this.ring(x, 1.1, z, color, size, 0.9, false);
    this.ring(x, 0.08, z, color, size, 0.9);
    this.burst(x, 1.2, z, color, 14, size * 1.4);
  }
  castGlyph(pattern, actor) {
    const group = new this.T.Group();
    group.position.set(actor.x, 1.6, actor.z);
    group.rotation.y = actor.angle;
    const circle = this.mesh('circle', pattern.color);
    circle.scale.setScalar(1.25);
    group.add(circle);
    const inner = this.mesh('circle', pattern.color);
    inner.scale.setScalar(0.78);
    group.add(inner);
    const shape = pattern.shape === 'lightning' ? 'crystal' : pattern.shape;
    const count = 5 + BOSS_PATTERNS.indexOf(pattern) % 5;
    for (let i = 0; i < count; i++) {
      const symbol = this.mesh(shape, pattern.color);
      const a = i * TAU / count;
      symbol.position.set(Math.sin(a) * 1.05, Math.cos(a) * 1.05, 0);
      symbol.scale.setScalar(shape === 'needle' ? 0.14 : 0.12);
      symbol.rotation.z = -a;
      group.add(symbol);
    }
    this.glow(group, pattern.color, 2.7);
    this.effect(group, 0.85, progress => {
      group.rotation.z = progress * 0.75;
      group.scale.setScalar((0.4 + ease(progress * 3) * 0.6) * (1 - ease((progress - 0.65) / 0.35)));
    });
  }
  telegraph(x, z, color, radius = 1.15) {
    const group = new this.T.Group();
    group.position.set(x, 0.045, z);
    const ring = this.mesh('circle', color);
    ring.rotation.x = -Math.PI / 2;
    ring.scale.setScalar(radius);
    group.add(ring);
    const inner = this.mesh('circle', color);
    inner.rotation.x = -Math.PI / 2;
    inner.scale.setScalar(radius * 0.55);
    group.add(inner);
    for (let i = 0; i < 4; i++) {
      const bar = this.mesh('hammer', color);
      bar.scale.set(radius * 2, 0.018, 0.025);
      bar.rotation.y = i * Math.PI / 4;
      group.add(bar);
    }
    this.root.add(group);
    return group;
  }
  lightning(x, z, color) {
    const group = new this.T.Group();
    group.position.set(x, 0, z);
    for (let i = 0; i < 10; i++) {
      const segment = this.mesh('beam', color);
      const a = (i % 2 ? -1 : 1) * 0.18;
      segment.position.set(a, 0.35 + i * 0.65, 0);
      segment.scale.set(0.045, 0.85, 0.045);
      segment.rotation.z = a * 3;
      group.add(segment);
    }
    this.glow(group, color, 4).position.y = 0.8;
    this.effect(group, 0.28, progress => group.scale.set(1 - progress * 0.5, 1, 1 - progress * 0.5));
    this.ring(x, 0.08, z, color, 1.1);
    this.burst(x, 0.25, z, color, 12, 1.6);
  }
  melee(pattern, actor) {
    const group = new this.T.Group();
    this.root.add(group);
    const core = this.mesh(pattern.shape, pattern.color);
    group.add(core);
    const glow = this.glow(group, pattern.color, 3);
    return {
      group,
      core,
      glow
    };
  }
  update(dt) {
    for (let i = this.fleeting.length - 1; i >= 0; i--) {
      const effect = this.fleeting[i];
      effect.life -= dt;
      if (effect.life <= 0) {
        effect.group.removeFromParent();
        this.fleeting.splice(i, 1);
      } else {
        effect.update(1 - effect.life / effect.max);
      }
    }
  }
  clear() {
    this.root.clear();
    this.fleeting.length = 0;
  }
  dispose() {
    this.clear();
    this.root.removeFromParent();
    Object.values(this.geometries).forEach(geometry => geometry.dispose());
    this.materials.forEach(material => material.dispose());
    this.texture.dispose();
  }
}

export const WITCH_LOADOUT = Object.freeze({ equipmentEnabled: false, meleeAR: 320, criticalAR: 400, hpMultiplier: 0.25, staminaMultiplier: 0.25 });
const ASCENSION_PARRIES = 3;
const WITCH_TIME_LIMIT = 90;
const shoulders = [5, 7, 4, 6];
export const WITCH_BINDINGS = Object.freeze(BOSS_PATTERNS.map((p, i) => Object.freeze({
  id: p.id, key: ['Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','KeyJ','KeyK','KeyU'][i],
  button: [5,7,4,5,7,4,6,5,7,4][i], modifier: i === 0 ? 12 : i === 7 ? null : i < 3 ? null : i < 7 ? 3 : 12
})));
const down = (pad, index) => !!(pad?.buttons[index]?.pressed || pad?.buttons[index]?.value > 0.4);
export function witchInput(keys, pad, bindings = WITCH_BINDINGS) {
  if (pad) {
    const directions = readDpad(pad);
    pad = { ...pad, buttons: Array.from({ length: Math.max(16, pad.buttons.length) }, (_, i) => i >= 12 && i <= 15 ? { pressed: directions[['up','down','left','right'][i-12]] } : pad.buttons[i]) };
  }
  const active = bindings.filter(b => keys.has(b.key) || down(pad, b.button) &&
    (b.modifier === null ? !bindings.some(other => other.modifier !== null && down(pad, other.modifier)) : down(pad, b.modifier)));
  return active.map(b => b.id);
}

export function installPatch4(context) {
  if (context.patch4) return context.patch4;
  const { world, scene, input, hud } = context;
  const doc = context.document || globalThis.document;
  let selected = false, previous = new Set(), projectiles = [], cast = null, model;
  const pendingKeys = new Set();
  let pendingParry = false, criticalVisual=null;
  let timeRemaining=WITCH_TIME_LIMIT, timeExpired=false;
  let parryCount=0, goddess=false, modelReferenceHeight=null, normalVitalReference=null;
  let hazards = [], serial = 0;
  const fx = new PlayerWitchMagicEffects(THREE, scene.scene);
  fx.root.name = 'patch4-player-magic';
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
    if (!active() || context.mode !== 'play' || /INPUT|SELECT|TEXTAREA/.test(event.target?.tagName) || event.repeat) return;
    if (event.code === 'KeyR') pendingParry = true;
    const binding = bindings.find(b => b.key === event.code);
    if (binding) { event.preventDefault(); pendingKeys.add(binding.id); }
  };
  globalThis.addEventListener('keydown', captureKey);
  const layers = [];
  const layer = (target, name, fn) => layers.push(installMethodLayer(target, name, fn));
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
  layer(hud,'reset',next=>function(...args){
    const result=next.apply(this,args);syncVitalWidths();
    queueMicrotask(()=>{syncFormGauge();syncTimer();});
    return result;
  });
  const formGauge=doc.createElement('section');
  formGauge.id='patch4-form-gauge';formGauge.hidden=true;
  formGauge.style.cssText='position:absolute;top:100px;left:32px;width:min(290px,75vw);padding:10px 12px;background:#17151edf;border:1px solid #ac82ba;color:#eed9ff;font:12px/1.6 sans-serif;pointer-events:none';
  const formLabel=doc.createElement('div'),formProgress=doc.createElement('progress');
  formProgress.max=ASCENSION_PARRIES;formProgress.value=0;formProgress.style.cssText='width:100%;accent-color:#cc91e6';
  formProgress.setAttribute('aria-label','争いの女神への変身・パリィ成功回数');
  formGauge.append(formLabel,formProgress);doc.getElementById('hud').append(formGauge);
  const timerGauge=doc.createElement('section');
  timerGauge.id='patch4-time-limit';timerGauge.hidden=true;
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
  layer(world,'emit',next=>function(type,actor=this.player,extra={}){
    const result=next.call(this,type,actor,extra);
    if(type==='parry'&&actor===this.player&&active()&&!this.finished&&!goddess){
      parryCount=Math.min(ASCENSION_PARRIES,parryCount+1);
      if(parryCount===ASCENSION_PARRIES){
        goddess=true;discardModel();
        fx.portal(actor.x,actor.z,0x63ffe2,2);
        this.say('争いの女神 エリスへ覚醒 — 全攻撃力2倍');
        next.call(this,'witchAscended',actor);
      }
      syncFormGauge();
    }
    return result;
  });
  layer(world,'hit',next=>function(attacker,target,data,...args){
    const hp=target.hp;
    const result=next.call(this,attacker,target,goddess&&active()&&attacker===this.player?{...data,ar:data.ar*2}:data,...args);
    if(criticalVisual&&attacker===this.player&&args[0]===true&&target.hp<hp){
      const pattern=criticalVisual.pattern;
      fx.ring(target.x,0.08,target.z,pattern.color,pattern.id==='hammer'?2.1:1.3);
      fx.burst(target.x,1.05,target.z,pattern.color,20,2);
      this.emit('witchCriticalImpact',attacker,{kind:pattern.id,target:target.id});
    }
    return result;
  });
  const panel = doc.createElement('fieldset');
  panel.id = 'patch4-player-mode';
  panel.innerHTML = '<legend>プレイヤーモード</legend><label><input type="radio" name="patch4-player" value="normal" checked> 通常プレイヤー</label> <label><input type="radio" name="patch4-player" value="witch"> 蝕みの魔女</label><details><summary>魔女の操作割り当て（全10攻撃）</summary><p>武器・盾なし。R / L2：パリィ、R1：近接攻撃・致命。ゲージ表示中はL2で攻撃・詠唱をキャンセルしてパリィ優先。△ / Y・十字↑を押しながら肩ボタンで追加攻撃。回避入力はボスと同じ長距離ワープ。設定は自動保存。</p><div class="patch4-bindings"></div></details>';
  panel.style.cssText = 'margin:12px 0;padding:10px;border:1px solid #89709f;color:#dfcdeb;font-size:12px';
  panel.querySelector('details').style.cssText = 'max-height:220px;overflow:auto;margin-top:8px';
  const save = () => { try { localStorage.setItem('ember-witch-bindings', JSON.stringify(bindings)); } catch {} };
  const rows = panel.querySelector('.patch4-bindings');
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
  layer(world, 'reset', next => function(...args) {
    clean();timeRemaining=WITCH_TIME_LIMIT;timeExpired=false;parryCount=0;goddess=false;discardModel();modelReferenceHeight=null;
    const result = next.apply(this, args);
    selected=panel.querySelector('[name="patch4-player"][value="witch"]').checked;
    this.player.witchPlayer = selected;
    normalVitalReference={hp:this.player.maxHp,stamina:this.player.maxStamina};
    if (selected) {
      this.player.hasShield = false; this.player.twoHand = false;
      this.player.maxHp *= WITCH_LOADOUT.hpMultiplier;
      this.player.hp = this.player.maxHp;
      this.player.maxStamina *= WITCH_LOADOUT.staminaMultiplier;
      this.player.stamina = this.player.maxStamina;
      this.rangedParryState.baseMaxStamina = this.player.maxStamina;
      this.staminaState.observe();
    }
    return result;
  });
  layer(world, 'equip', next => function(actor, changes) {
    if (actor.witchPlayer && !WITCH_LOADOUT.equipmentEnabled && ('weapon' in changes || 'shield' in changes)) return false;
    const result = next.call(this, actor, changes);
    if(result && actor.witchPlayer && changes.armorSet && this.progression?.stats){
      actor.maxHp *= WITCH_LOADOUT.hpMultiplier;
      actor.maxStamina *= WITCH_LOADOUT.staminaMultiplier;
      this.rangedParryState.baseMaxStamina *= WITCH_LOADOUT.staminaMultiplier;
      actor.hp = Math.min(actor.hp,actor.maxHp);
      actor.stamina = Math.min(actor.stamina,actor.maxStamina);
      normalVitalReference={hp:actor.maxHp/WITCH_LOADOUT.hpMultiplier,stamina:this.rangedParryState.baseMaxStamina/WITCH_LOADOUT.staminaMultiplier};
      this.staminaState.observe();
    }
    return result;
  });
  layer(world, 'weaponAR', next => function(actor) { return actor.witchPlayer ? WITCH_LOADOUT.criticalAR : next.call(this, actor); });
  layer(world,'startRoll',next=>function(actor,direction){
    if(actor!==this.player||!actor.witchPlayer)return next.call(this,actor,direction);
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
    const from={x:actor.x,z:actor.z};
    fx.portal(from.x,from.z,9791720);
    fx.portal(destination.x,destination.z,12296447,1.2);
    Object.assign(actor,{x:destination.x,z:destination.z,y:this.ground(destination.x,destination.z),vy:0,speed:0,visualJump:0,guard:false});
    if(this.lock?.hp>0)actor.angle=bearing(actor,this.lock);
    this.setState(actor,'witchWarp',0.32,{from,destination:{x:actor.x,z:actor.z},distance});
    this.emit('witchWarp',actor,{from,distance});
    this.staminaState.observe();return true;
  });
  layer(world,'invulnerable',next=>function(actor,...args){
    return actor===this.player&&actor.witchPlayer&&actor.hp>0&&actor.state==='witchWarp'&&actor.time<actor.duration||next.call(this,actor,...args);
  });
  function clearCriticalVisual(){
    for(const effect of criticalVisual?.effects||[])effect.group.removeFromParent();
    criticalVisual=null;
  }
  layer(world,'startCritical',next=>function(actor,target,kind,magicId='scythe'){
    const result=next.call(this,actor,target,kind);
    if(result&&actor===this.player&&actor.witchPlayer){
      endCast();clearCriticalVisual();
      const pattern=BOSS_PATTERNS.find(p=>p.id===magicId&&p.parryable)||BOSS_PATTERNS[7];
      const patterns=[pattern];
      if(goddess)patterns.push(BOSS_PATTERNS.find(p=>p.id==={scythe:'lance',lance:'hammer',hammer:'scythe'}[pattern.id]));
      criticalVisual={pattern,data:actor.data,effects:patterns.map(p=>{
        const effect=fx.melee(p,actor);effect.pattern=p;effect.group.name='patch4-critical-'+p.id;return effect;
      })};
      syncCriticalVisual();
    }
    return result;
  });
  layer(world,'setState',next=>function(actor,state,...args){
    if(actor===this.player&&state!=='critical')clearCriticalVisual();
    return next.call(this,actor,state,...args);
  });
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
    if (!pattern || world.finished || !world.available(p) || world.staminaState.isStunned(p)) return false;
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
      cast.extraEffect.group.name='patch4-simultaneous-'+extraId;
      cast.extraEffect.group.visible=false;
    }
    if (!pattern.parryable) fx.castGlyph(pattern, p);
    world.emit('attackStart', p, { kind: id, label: pattern.name });
    return true;
  }
  layer(world, 'startAttack', next => function(actor, kind) {
    if (!actor.witchPlayer) return next.call(this, actor, kind);
    return startSpell(kind === 'heavy' ? 'lance' : 'scythe');
  });
  layer(world, 'controls', next => function(frame, dt, yaw) {
    if (!active()) return next.call(this, frame, dt, yaw);
    const pressed = { ...frame.pressed }, held = { ...frame.held }, released = { ...frame.released };
    for (const action of ['light','heavy','guard','stance','weaponNext','shieldNext','armorNext','itemNext','itemPrev']) { delete pressed[action]; delete held[action]; delete released[action]; }
    const ids = [...new Set([...witchInput(input.keys, input.pad, bindings), ...pendingKeys])];
    pendingKeys.clear();
    const shoulderUsed = shoulders.some(i => down(input.pad, i));
    const modifierUsed = down(input.pad,3) || !!input.pad && Object.values(readDpad(input.pad)).some(Boolean);
    if (shoulderUsed || modifierUsed || bindings.some(b => input.keys.has(b.key))) { delete pressed.parry; delete held.parry; }
    if (input.keys.has('KeyR') && !previous.has('parry') || down(input.pad, 6) && !modifierUsed && !bindings.some(b => b.button === 6 && b.modifier === null) && !previous.has('parry')) pressed.parry = true;
    if (pendingParry) { pressed.parry = true; pendingParry = false; }
    const gaugeVisible=hud.parryGauge.options.parryGauge!==false&&!hud.parryGauge.el.hidden;
    if(gaugeVisible&&down(input.pad,6)&&!previous.has('l2'))pressed.parry=true;
    if(pressed.parry){
      ids.length=0;
      if(gaugeVisible&&['witchCast','attack','cast','kick'].includes(this.player.state)){
        endCast();this.buffer=null;this.attackHolds={};pendingKeys.clear();
        this.player.guard=false;this.player.speed=0;
        this.setState(this.player,'idle');
        this.emit('attackCancelled',this.player,{reason:'parryPriority'});
      }
    }
    const result = next.call(this, { ...frame, pressed, held, released }, dt, yaw);
    for (const id of ids) if (!previous.has(id)) { startSpell(id); break; }
    previous = new Set([...witchInput(input.keys,input.pad,bindings), ...(down(input.pad,6)?['l2']:[]), ...(input.keys.has('KeyR') || down(input.pad, 6) && !modifierUsed ? ['parry'] : [])]);
    this.player.hasShield = false; this.player.twoHand = false;
    return result;
  });
  function aimTarget() {
    return world.lock?.hp > 0 ? world.lock : world.live().sort((a,b)=>Math.hypot(a.x-world.player.x,a.z-world.player.z)-Math.hypot(b.x-world.player.x,b.z-world.player.z))[0] || { x:world.player.x+Math.sin(world.player.angle)*5,z:world.player.z+Math.cos(world.player.angle)*5 };
  }
  function endCast() {
    for(const casting of [cast,...(cast?.companions||[])])for(const portal of casting?.portalPoints||[])portal.mesh.removeFromParent();
    cast?.extraEffect?.group.removeFromParent();
    cast=null;
  }
  function shoot(pattern, angle, speed, origin = world.player, color = pattern.color, radius = 0.21) {
    if (projectiles.length >= BOSS_CONFIG.projectileLimit) {
      return;
    }
    const mesh = fx.bolt(pattern, color);
    mesh.userData.patternId = pattern.id;
    const x = origin.x;
    const z = origin.z;
    mesh.position.set(x, 1, z);
    mesh.rotation.y = angle;
    projectiles.push({
      id: serial++,
      x,
      z,
      angle,
      speed,
      radius,
      life: 5,
      pattern,
      color,
      mesh,
      vx: Math.sin(angle),
      vz: Math.cos(angle)
    });
  }
  function fan(pattern, count, spread, speed, angle = bearing(world.player, aimTarget()), origin = world.player) {
    for (let i = 0; i < count; i++) {
      shoot(pattern, angle + (i - (count - 1) / 2) * spread, speed, origin);
    }
    fx.burst(origin.x, 1.3, origin.z, pattern.color, 6, 0.8);
    fx.ring(origin.x, 1.2, origin.z, pattern.color, 0.7, 0.4, false);
  }
  function emitPattern(cast) {
    const pattern = cast.pattern;
    const speed = 1;
    const t = (cast.time - cast.castWindup) * speed;
    if (t < 0) {
      return;
    }
    const due = (count, interval, callback) => {
      while (cast.fired < count && t + 1e-9 >= cast.fired * interval) {
        if (pattern.id !== 'thunder' && (pattern.id !== 'spiral' || cast.fired % 5 === 0)) {
          world.emit('bossAttack', world.player, { pattern: pattern.id });
        }
        callback(cast.fired++);
      }
    };
    switch (pattern.id) {
    case 'astral':
      due(5, 0.39, () => fan(pattern, 3, 0.13, 8.3));
      break;
    case 'lotus':
      due(3, 0.73, i => fan(pattern, 9, 0.135, 6.7 + i * 0.4));
      break;
    case 'frost':
      due(5, 0.34, i => fan(pattern, 7, 0.075, 10.3, bearing(world.player, aimTarget()) + (i % 2 ? 0.04 : -0.04)));
      break;
    case 'thunder':
      due(cast.extended ? 13 : 4, 0.61, i => {
        const player = aimTarget();
        const points = [{
            x: player.x,
            z: player.z
          }];
        for (const sign of [-1, 1]) {
          points.push({
            x: clamp(player.x + sign * 2.3, -11, 11),
            z: clamp(player.z + (i % 2 ? sign * 1.8 : -1), -11, 11)
          });
        }
        for (const point of points) {
          hazards.push({
            ...point,
            time: 0,
            delay: 0.9,
            radius: 1.05,
            audible: point === points[0],
            pattern,
            mesh: fx.telegraph(point.x, point.z, pattern.color, 1.05)
          });
        }
      });
      break;
    case 'eclipse':
      due(3, 0.76, i => {
        for (let j = 0; j < 32; j++) {
          shoot(pattern, j * TAU / 32 + i * 0.065, 5.5 + i * 0.6, world.player, pattern.color, 0.23);
        }
        fx.ring(world.player.x, 1, world.player.z, pattern.color, 2, 0.75);
      });
      break;
    case 'spiral':
      due(30, 0.095, i => {
        const angle = cast.aim + i * 0.18;
        shoot(pattern, angle, 6.5);
        shoot(pattern, angle + Math.PI, 6.5);
        if (i % 5 === 0) {
          fx.ring(world.player.x, 1.2, world.player.z, pattern.color, 0.7, 0.45, false);
        }
      });
      break;
    case 'prism': {
        if (!cast.portalPoints) {
          createPrismPortals(cast);
        }
        due(cast.extended ? 13 : 4, 0.48, i => {
          for (const portal of cast.portalPoints) {
            shoot(pattern, portal.angle + (i % 2 ? 0.075 : -0.075), 7.6, portal, portal.color, 0.18);
            fx.ring(portal.x, 1.1, portal.z, portal.color, 0.6, 0.4, false);
          }
        });
        break;
      }
    }
  }
  function createPrismPortals(cast) {
    cast.portalPoints = Array.from({ length: 6 }, (_, i) => {
      const a = i * TAU / 6 + 0.25;
      const point = {
        x: Math.sin(a) * 10.4,
        z: Math.cos(a) * 10.4,
        color: [16743886, 10456063, 7593983, 8519614, 16768130, 16753277][i]
      };
      point.angle = bearing(point, aimTarget());
      point.mesh = fx.telegraph(point.x, point.z, point.color, 0.7);
      const gate = fx.mesh('circle', point.color);
      gate.position.y = 1.1;
      gate.rotation.y = point.angle;
      gate.scale.set(0.65, 0.95, 0.65);
      point.mesh.add(gate);
      fx.portal(point.x, point.z, point.color, 0.7);
      return point;
    });
  }
  function hit(pattern, target, origin) {
    const player = world.player, position = { x: player.x, z: player.z, angle: player.angle };
    Object.assign(player, { x: origin.x, z: origin.z, angle: Math.atan2(target.x-origin.x,target.z-origin.z) });
    try { world.hit(player, target,
      { staminaDamage: 24, kind: pattern.parryable ? 'light' : 'magic', ar: pattern.parryable ? WITCH_LOADOUT.meleeAR * pattern.ar / 470 : pattern.ar * 0.32, poise: pattern.parryable ? 35 : 8, unparryable: !pattern.parryable, continuous: true, element: 'magic' }); } finally { Object.assign(player, position); }
  }
  layer(world, 'step', next => function(dt, ...args) {
    const before = this.clock, result = next.call(this, dt, ...args);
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
  });
  layer(scene, 'update', next => function(...args) {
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
        model.name='patch4-player-witch';this.scene.add(model);
      }
      for (const rig of this.rigs) if (rig.actor === world.player) rig.root.visible=false;
      model.scale.setScalar((model.userData.baseScale||1)*(world.player.state==='witchWarp'?0.25+0.75*clamp(world.player.time/0.32,0,1):1));
      model.visible=true; model.position.set(world.player.x,(world.player.y||0)+(model.userData.groundOffset||0),world.player.z); model.rotation.y=world.player.angle;
      model.userData.update(world.clock,world.player,{stage:cast||criticalVisual?'cast':'idle'});
      const pose=model.userData.parryRig;
      pose.spine.rotation.y=0;pose.lArm.rotation.y=0;pose.lArm.rotation.z=0;pose.lElbow.rotation.x=0;
      if(world.player.state==='parry')applyParryPose(pose,world.player.time);
      if(criticalVisual){
        const prepare=ease(world.player.time/0.65),swing=ease((world.player.time-0.65)/0.17);
        pose.lArm.rotation.set(-1.2*prepare,-0.35+0.7*swing,0.2*prepare);
        pose.lElbow.rotation.x=-0.45*prepare;
        pose.spine.rotation.x=-0.12*prepare+0.2*swing;
        pose.spine.rotation.y=criticalVisual.pattern.id==='scythe'?-0.4*prepare+0.8*swing:0;
      }
      syncCriticalVisual();
    } else if (model) model.visible=false;
    return next.apply(this,args);
  });
  layer(hud, 'update', next => function(...args) {
    const result=next.apply(this,args);
    syncFormGauge();syncVitalWidths();syncTimer();
    if (active()) {
      if(!hud.parryGauge.el.hidden&&['witchCast','attack','cast','kick'].includes(world.player.state)){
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
  });
  const guide=doc.getElementById('controls-dialog');
  const witchGuide=doc.createElement('section');
  witchGuide.id='patch4-controls-guide';witchGuide.hidden=true;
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
  layer(guide,'showModal',next=>function(...args){refreshGuide();return next.apply(this,args);});
  layer(world,'step',next=>function(dt,...args){
    const counting=active()&&context.mode==='play'&&!this.finished&&!this.equipmentPaused&&!this.equipmentFault&&this.enemyDrill?.mode!=='preview'&&this.knightDrill?.mode!=='preview';
    const result=next.call(this,dt,...args);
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
  });
  context.patch4 = { startSpell, get timeLimit() { return {remaining:timeRemaining,expired:timeExpired}; }, get form() { return {parries:parryCount,goddess}; }, get bindings() { return bindings; }, uninstall() { globalThis.removeEventListener('keydown', captureKey); clean(); fx.dispose(); layers.reverse().forEach(remove=>remove()); panel.remove(); hpBar.style.width=originalVitalWidths[0];staminaBar.style.width=originalVitalWidths[1]; formGauge.remove(); timerGauge.remove(); witchGuide.remove(); standardGuide.forEach(e=>{e.hidden=false;e.style.display='';}); if(model) { model.traverse(o=>{o.geometry?.dispose(); if(o.material) o.material.dispose();}); model.removeFromParent(); } delete context.patch4; } };
  return context.patch4;
}
