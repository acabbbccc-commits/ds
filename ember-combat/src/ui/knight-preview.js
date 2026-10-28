import { KNIGHT_ENEMIES, KNIGHT_ATTACKS, KNIGHT_SOURCES, knightRegion } from '../data/knights.js';
import { attackFrame, attackRoot } from '../combat/attack-motion.js';
import { menuDirection, moveMenuFocus } from './menu-input.js';

const $=id=>document.getElementById(id);
const referenceImages=Object.fromEntries(Object.entries(import.meta.glob('../assets/knight-references/*.jpg',{eager:true,query:'?url',import:'default'})).map(([path,url])=>[path.split('/').pop(),url]));
const stances={'@idle':'待機 / 装備モデル','@walk':'歩行','@guard':'盾を構える'};
const option=(value,label)=>{const o=document.createElement('option');o.value=value;o.textContent=label;return o;};
export class KnightPreview {
  constructor(world,scene,hud,input,activate,home){
    Object.assign(this,{world,scene,hud,input,activate,previewTime:0,paused:false,orbit:0});
    this.buttons=[];
    for(const [type,spec] of Object.entries(KNIGHT_ENEMIES)){
      $('enemy-variant').append(option(type,spec.label));
      const button=document.createElement('button');button.type='button';button.dataset.enemyPreview=type;
      const name=document.createElement('span');name.textContent=spec.label.replace('騎士 / ',' / ').replace('ナイト / ',' / ');
      const small=document.createElement('small');small.textContent=`HP ${spec.regions.map(r=>r.hp).join(' / ')} · プレビュー ↗`;
      button.append(name,small);button.onclick=()=>this.open(type);$('enemy-preview-buttons').append(button);this.buttons.push(button);
      $('encounter-select').append(option(type,spec.label));
    }
    const restart=()=>{this.activate($('enemy-variant').value,$('enemy-region').value);};
    $('enemy-variant').onchange=restart;$('enemy-region').onchange=restart;
    $('enemy-mode').onchange=restart;$('enemy-attack').onchange=restart;
    $('enemy-replay').onclick=restart;$('enemy-reset').onclick=restart;
    $('enemy-speed').onchange=()=>{world.timeScale=+$('enemy-speed').value;input.clear();if(world.enemyDrill?.mode!=='preview')$('enemy-speed').blur();};
    $('enemy-view').onchange=()=>{this.orbit=0;};
    $('enemy-pause').onclick=()=>this.setPaused(!this.paused);
    $('enemy-step').onclick=()=>{this.setPaused(true);this.previewTime=Math.min(this.duration,this.previewTime+1/30);};
    $('enemy-time').oninput=()=>{this.setPaused(true);this.previewTime=+$('enemy-time').value;};
    $('enemy-exit').onclick=home;
    $('enemy-reference-toggle').onclick=()=>{const hide=!$('enemy-reference').hidden;$('enemy-reference').hidden=hide;$('enemy-preview').classList.toggle('references-hidden',hide);$('enemy-reference-toggle').textContent=hide?'資料を表示':'資料を隠す';$('enemy-reference-toggle').setAttribute('aria-expanded',String(!hide));};
    $('enemy-stage').addEventListener('wheel',e=>{if(world.enemyDrill?.mode!=='preview')return;e.preventDefault();$('enemy-zoom').value=Math.max(4.5,Math.min(11,+$('enemy-zoom').value+Math.sign(e.deltaY)*.4));},{passive:false});
  }
  open(type){$('enemy-mode').value='preview';$('enemy-attack').replaceChildren(option('@idle',stances['@idle']));this.activate(type);}
  close(){$('enemy-preview').hidden=true;document.body.classList.remove('enemy-lab','enemy-inspecting');}
  setPaused(value){this.paused=value;$('enemy-pause').textContent=value?'再生':'一時停止';$('enemy-pause').setAttribute('aria-pressed',String(value));}
  reset(){
    const w=this.world;if(!w.knightCatalogMode){this.close();return;}
    const a=w.enemies[0],type=a.type,spec=KNIGHT_ENEMIES[type],previous=$('enemy-attack').value;
    $('enemy-preview').hidden=false;document.body.classList.add('enemy-lab');$('enemy-variant').value=type;
    $('enemy-region').replaceChildren(...spec.regions.map(r=>option(r.id,`${r.label} · HP ${r.hp}`)));$('enemy-region').value=a.region;
    $('enemy-attack').replaceChildren(...Object.entries(stances).filter(([id])=>id!=='@guard'||spec.shield||type==='silverGreatbow').map(([id,label])=>option(id,label)),...Object.entries(KNIGHT_ATTACKS[type]).map(([id,d])=>option(id,d.label+(d.counterOnly?' / 成功時の反撃':''))));
    $('enemy-attack').value=[...$('enemy-attack').options].some(o=>o.value===previous)?previous:'@idle';
    const mode=$('enemy-mode').value,id=$('enemy-attack').value,preview=mode==='preview';
    if(this.lastType!==type){$('enemy-zoom').value=spec.family==='heavy'?7.2:type==='silverSpear'?7.8:spec.family==='silver'?6.5:5.8;this.lastType=type;}
    w.enemyDrill={mode,attack:id,view:.22,distance:+$('enemy-zoom').value,height:spec.family==='balder'?1.3:spec.family==='heavy'?1.6:1.55};w.timeScale=+$('enemy-speed').value;
    a.x=a.z=a.y=0;a.angle=0;a.brain=.9;w.player.x=0;w.player.z=id==='greatShot'||id==='shot'?8:id==='charge'?4.0:id==='runningSlash'||id==='lunge'?5.2:id==='bash'?1.4:2.0;w.player.angle=Math.PI;w.lock=a;
    this.previewTime=0;this.setPaused(false);this.duration=3;this.input.clear();this.input.setTestLatch('none');
    if(KNIGHT_ATTACKS[type][id]){if(preview||mode==='repeat')w.startKnightAttack(a,id);this.duration=KNIGHT_ATTACKS[type][id].duration;}
    else{a.state=id==='@guard'?'guard':'idle';a.guard=id==='@guard';if(a.guard){a.ranged=false;a.hasShield=true;}if(mode==='repeat')w.aiFrozen=true;}
    // The preset posture is a pure inspection choice; free combat always uses the original loadout.
    if(mode==='combat'){a.ranged=!!spec.ranged;a.hasShield=spec.shield;}
    document.body.classList.toggle('enemy-inspecting',preview);
    if(!preview)document.activeElement?.blur();
    $('enemy-playback').hidden=!preview;$('enemy-view-controls').hidden=!preview;$('enemy-attack').disabled=mode==='combat';
    $('enemy-lab-title').textContent=spec.label;$('enemy-profile').textContent=`HP ${a.maxHp} · ${a.soulReward} SOULS`;
    $('enemy-stage-label').textContent=preview?'3D MODEL / MOTION':mode==='repeat'?'ATTACK PRACTICE':'FREE COMBAT';
    this.updateReference(type,id);this.updateBands(a.data);this.scene.bind(w);this.hud.reset(w);w.drainEvents();
  }
  updateReference(type,id){
    this.referenceId=id;
    const spec=KNIGHT_ENEMIES[type],d=KNIGHT_ATTACKS[type][id],region=knightRegion(type,this.world.options.knightRegion);
    $('enemy-reference-image').src=referenceImages[spec.image];$('enemy-reference-image').alt=spec.equipment+'の参照画像';
    $('enemy-reference-caption').textContent=spec.imageNote||`${spec.equipment} / Dark Souls Wiki`;
    $('enemy-appearance').textContent=spec.appearance;
    $('enemy-move-name').textContent=d?.label||stances[id];$('enemy-move-note').textContent=d?.note||'向きと距離を変えて、装備・輪郭・盾の形を参照画像と比較できます。';
    $('enemy-move-stats').replaceChildren();
    const stats=d?[['攻撃力',d.ar===0?'—':d.powers?.join(' → ')||d.ar],[d.sequence?'初段予備 / 代表判定 / 最終後隙':'予備 / 判定 / 後隙',`${d.windup.toFixed(2)} / ${d.active.toFixed(2)} / ${d.recovery.toFixed(2)} 秒`],['全体',`${this.duration.toFixed(2)} 秒${d.sequence?` · ${d.sequence.length}段`:''}`],['防御',d.parryStance?'正面の近接を待って反撃':d.switchToMelee?'持ち替え / ダメージなし':`${d.unguardable?'ガード貫通':'ガード可能'} · ${d.unparryable?'パリィ不可':'パリィ可能'}`]]:[['HP',`${region.hp} / ${region.label}`],['確認',id==='@walk'?'関節付き歩行':id==='@guard'?'盾と左手の位置':'装備モデル・呼吸']];
    for(const [label,value] of stats){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;$('enemy-move-stats').append(dt,dd);}
    $('enemy-power-note').textContent=(!d?'':d.powerSource==='user-guide'?'攻撃力：ユーザー提示のガイド系近似値（原本未照合）':d.powerSource==='mixed'?'攻撃力：盾打ちは提示値、追撃は今回設定':d.ar===0?'攻撃力なし / 動作時間は今回設定':'攻撃力：不明のため今回設定した調整値')+(spec.family==='heavy'?' · ヘビーナイトはパリィ後のリポスト不可。通常攻撃で追撃。':'');
    const source=KNIGHT_SOURCES[spec.family];$('enemy-sources').replaceChildren();
    const sources=[source,...(type==='heavyMace'?[{title:'メイスの形状・装備資料',url:'https://darksouls.wikidot.com/mace'}]:[]),...(type==='heavyGreatsword'?[{title:'大剣の装備資料',url:'https://darksouls.wikidot.com/greatsword'}]:[]),...(spec.family==='heavy'?[{title:'パリィ・リポストの対象',url:'https://darksouls.wikidot.com/parry'}]:[])];
    for(const s of sources){const link=document.createElement('a');link.href=s.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent=s.title+' ↗';$('enemy-sources').append(link);}
  }
  updateBands(data){
    const bands=$('enemy-timeline-bands');bands.replaceChildren();
    if(!data.motion)return;
    for(const w of data.windows||[data]){
      for(const [start,end,kind] of [[w.poseStart||0,w.windup,'windup'],[w.windup,w.windup+w.active,'active'],[w.windup+w.active,w.windup+w.active+w.recovery,'recovery']]){
        const b=document.createElement('i');b.className=kind;b.style.left=`${start/this.duration*100}%`;b.style.width=`${Math.max(0,end-start)/this.duration*100}%`;bands.append(b);
      }
    }
  }
  navigate(frame,input,clock){
    if(!input.pad)return;
    const elements=[...$('enemy-preview').querySelectorAll('select,button,input,a')].filter(e=>!e.disabled&&e.getClientRects().length);
    if(frame.pressed.confirm){const active=document.activeElement;if(active?.tagName==='SELECT')moveMenuFocus(elements,active,1);else if(elements.includes(active))active.click();else elements[0]?.focus();return;}
    if(clock<(this.navAt||0))return;
    const {x,y}=menuDirection(input.pad,input.dpad),active=document.activeElement;
    if(x&&active?.tagName==='SELECT'){active.selectedIndex=(active.selectedIndex+Math.sign(x)+active.options.length)%active.options.length;active.dispatchEvent(new Event('change'));}
    else if(x&&active?.type==='range'){active.value=+active.value+Math.sign(x)*(active.id==='enemy-time'?1/30:.3);active.dispatchEvent(new Event('input'));}
    else if(y||x)moveMenuFocus(elements,active,y||x);else return;
    this.navAt=clock+.23;
  }
  update(dt){
    const w=this.world;if(!w.knightCatalogMode||!w.enemyDrill)return;
    const a=w.enemies[0],preview=w.enemyDrill.mode==='preview',id=$('enemy-attack').value;
    if(!preview&&a.state==='attack'&&a.data.attackId&&this.referenceId!==a.data.attackId){this.duration=a.duration;this.updateReference(a.type,a.data.attackId);}
    if(preview){
      if(!this.paused){this.previewTime+=dt*w.timeScale;if(this.previewTime>this.duration){if($('enemy-loop').checked)this.previewTime%=this.duration;else{this.previewTime=this.duration;this.setPaused(true);}}}
      w.clock=this.previewTime;a.time=this.previewTime;a.speed=id==='@walk'?1.25:0;a.walkPhase=this.previewTime*4.6;
      if(a.state==='attack'){a.z=attackRoot(a.data,a.time);if(a.data.switchToMelee){a.ranged=a.time<a.data.windup;a.hasShield=!a.ranged&&a.type==='silverGreatbow';}}
      const view=$('enemy-view').value;if(view==='orbit'){this.orbit+=dt*.35;w.enemyDrill.view=this.orbit;}else w.enemyDrill.view=+view;
      w.enemyDrill.distance=+$('enemy-zoom').value;
      w.projectiles=[];
      if(a.data.projectile&&a.time>a.data.windup){const elapsed=a.time-a.data.windup;w.projectiles=[{id:-1,kind:a.data.projectile,x:0,y:a.data.projectile==='greatArrow'?1.55:1.22,z:.65+elapsed*a.data.projectileSpeed,angle:0,length:a.data.projectile==='greatArrow'?1.65:.55}];}
      $('enemy-time').max=this.duration;$('enemy-time').value=this.previewTime;
      $('enemy-time-label').textContent=`${this.previewTime.toFixed(2)} / ${this.duration.toFixed(2)} 秒`;
    }
    const d=attackFrame(a.data,a.time),phase=a.state!=='attack'?(a.guard?'ガード':a.speed?'歩行':'待機'):d.parryStance?(a.time>=d.parryOpen&&a.time<d.parryClose?'パリィ待ち':'構え移行'):a.time<d.windup?'予備動作':a.time<d.windup+d.active?(d.projectile?'射出':'攻撃判定'):'後隙';
    $('enemy-phase').textContent=phase;$('enemy-phase').dataset.phase=phase==='攻撃判定'||phase==='射出'?'active':'other';
    $('enemy-live-status').textContent=`HP ${Math.ceil(a.hp)} / ${a.maxHp} · ${a.data.label||stances[id]||a.state} · ${(a.time*30).toFixed(1)}f`;
  }
}
