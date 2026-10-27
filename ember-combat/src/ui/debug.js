import {WEAPONS} from '../data/combat.js';
const $=id=>document.getElementById(id);
const names={light:'通常攻撃',heavy:'強攻撃',running:'ダッシュ斬り',jump:'ジャンプ攻撃',kick:'キック',retreat:'ステップバック斬り',parry:'パリィ',stance:'構え変更',heal:'エスト',dodge:'回避',roll:'ローリング',backstep:'バックステップ',backstab:'バックスタブ',riposte:'リポスト',plunge:'落下攻撃',sprint:'ダッシュ',guardWalk:'ガード移動',strafe:'ストレイフ',walk:'歩行',guard:'ガード',shieldPoke:'盾チク'};
export class DebugPanel {
  constructor(){this.enabled=false;this.entries=[];this.origin=performance.now();this.dirty=false;this.lastRender=0;
    $('debug-clear').onclick=()=>this.clear();$('debug-close').onclick=()=>this.setEnabled(false);$('debug-save').onclick=()=>this.save();
  }
  setEnabled(value){this.enabled=value;$('debug-panel').hidden=!value;document.body.classList.toggle('debugging',value);if(value){this.clear();this.add('SYS','入力テスト開始','READY');}}
  clear(){this.entries=[];this.origin=performance.now();this.dirty=true;this.render();}
  add(source,label,result,extra={}){if(!this.enabled)return;this.entries.unshift({seconds:+((performance.now()-this.origin)/1000).toFixed(3),source,label,result,...extra});if(this.entries.length>180)this.entries.pop();this.dirty=true;}
  input(history,world){if(!this.enabled)return;for(const e of history)this.add(e.source,`${e.key} ${e.edge}`,e.action,{state:world.player.state,stamina:+world.player.stamina.toFixed(2),raw:e});}
  event(e,world){if(!this.enabled)return;
    const extra={state:world.player.state,stamina:+world.player.stamina.toFixed(2),simulationTime:+world.clock.toFixed(3),weapon:world.player.weapon,twoHand:world.player.twoHand,load:world.player.load};
    const motionName=motion=>['light','heavy','running','jump','retreat','shieldPoke'].includes(motion)?`${WEAPONS[world.player.weapon].label} ${names[motion]||motion} ${world.player.twoHand?'2H':'1H'}`:({item:'アイテム使用',cast:'詠唱',dead:'死亡',stagger:'被弾仰け反り',guardbreak:'ガード崩れ',poise:'強靭',blossom:'緑花草',fire:'炎付与',lightning:'雷付与',magic:'魔法付与',ironflesh:'鉄の体',defense:'魔法防護'})[motion]||names[motion]||motion;
    if(e.type==='inputQueued')this.add('SIM',names[e.action]||e.action,'予約',extra);
    if(e.type==='inputExpired')this.add('SIM',names[e.action]||e.action,`失効 / ${e.state}`,extra);
    if(e.type==='inputReplaced')this.add('SIM',names[e.action]||e.action,'別入力で上書き',extra);
    if(e.type==='actionRejected')this.add('SIM','実行不可',e.reason,extra);
    if(e.type==='stateChanged')this.add('SIM',`${e.previous} → ${e.state}`,`${Math.round(e.duration*30)}f`,extra);
    if(e.type==='attackStart'&&e.label)this.add('ENEMY',e.label,'黒騎士 / 攻撃開始',extra);
    if(e.type==='motionStarted')this.add('MOTION',motionName(e.motion),'開始',extra);
    if(e.type==='motionResult')this.add('MOTION',motionName(e.motion),e.success?'成功 / 完了':`失敗 / ${e.reason}`,extra);
    if(e.type==='motionConfirmed'&&e.id===world.player.id)this.add('SUCCESS',motionName(e.motion),e.result,extra);
    if(e.type==='locomotion')this.add('MOTION',names[e.motion]||e.motion,'成功 / 動作中',extra);
    if(e.type==='itemSelected')this.add('ITEM',e.item,'選択',extra);
    if(e.type==='itemUsed')this.add('SUCCESS',motionName(e.item),'アイテム使用成功',extra);
    if(e.type==='lock'||e.type==='lockReleased')this.add('SUCCESS','ロックオン',e.type==='lock'?'対象捕捉成功':'解除成功',extra);
    if(e.type==='status'||e.type==='bleed'||e.type==='curse')this.add('STATUS',e.status||e.type,'発症',extra);
    if(['hit','block','parry','guardbreak'].includes(e.type))this.add('HIT',e.type,e.damage?`${e.damage} HP`:'成立',extra);
  }
  update(frame,world){if(!this.enabled)return;const p=world.player;$('debug-state').textContent=p.state;$('debug-frame').textContent=p.duration>0?`${(p.time*30).toFixed(1)} / ${(p.duration*30).toFixed(0)} f`:`${(p.time*30).toFixed(1)} f`;$('debug-stamina').textContent=p.stamina.toFixed(1);$('debug-flags').textContent=world.invulnerable(p)?'INVULNERABLE':p.guard?'GUARD':world.buffer?'BUFFERED':'—';$('debug-axes').textContent=`LS ${frame.move.x.toFixed(2)}, ${frame.move.y.toFixed(2)} / RS ${frame.camera.x.toFixed(2)}, ${frame.camera.y.toFixed(2)}`;if(this.dirty&&performance.now()-this.lastRender>70)this.render();}
  render(){this.lastRender=performance.now();this.dirty=false;const list=$('debug-history');list.replaceChildren();for(const entry of this.entries){const row=document.createElement('li');row.className=`debug-${entry.source.toLowerCase()}`;const time=document.createElement('time');time.textContent=entry.seconds.toFixed(2);const label=document.createElement('span');label.textContent=`${entry.source}  ${entry.label}`;const result=document.createElement('span');result.textContent=entry.result;row.append(time,label,result);list.append(row);}$('debug-count').textContent=`${this.entries.length} EVENTS`;}
  save(){const blob=new Blob([JSON.stringify({version:1,date:new Date().toISOString(),entries:[...this.entries].reverse()},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`ember-input-${new Date().toISOString().replaceAll(':','-')}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
