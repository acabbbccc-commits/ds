import { WEAPONS } from '../data/combat.js';
const $ = id => document.getElementById(id);
const names = {
  light: '通常攻撃',
  heavy: '強攻撃',
  running: 'ダッシュ斬り',
  jump: 'ジャンプ攻撃',
  kick: 'キック',
  retreat: 'ステップバック斬り',
  parry: 'パリィ',
  stance: '構え変更',
  heal: 'エスト',
  dodge: '回避',
  roll: 'ローリング',
  backstep: 'バックステップ',
  backstab: 'バックスタブ',
  riposte: 'リポスト',
  sprint: 'ダッシュ',
  guardWalk: 'ガード移動',
  strafe: 'ストレイフ',
  walk: '歩行',
  guard: 'ガード',
  shieldPoke: '盾チク'
};

export class DebugPanel {
  constructor() {
    this.enabled = false;
    this.entries = [];
    this.origin = performance.now();
    this.dirty = false;
    this.lastRender = 0;
    $('debug-clear').onclick = () => this.clear();
    $('debug-close').onclick = () => this.setEnabled(false);
    $('debug-save').onclick = () => this.save();
  }
  setEnabled(value) {
    this.enabled = value;
    $('debug-panel').hidden = !value;
    document.body.classList.toggle('debugging', value);
    if (value) {
      this.clear();
      this.add('SYS', '入力テスト開始', 'READY');
    }
  }
  clear() {
    this.entries = [];
    this.origin = performance.now();
    this.dirty = true;
    this.render();
  }
  add(source, label, result, extra = {}) {
    if (!this.enabled) {
      return;
    }
    this.entries.unshift({
      seconds: +((performance.now() - this.origin) / 1000).toFixed(3),
      source,
      label,
      result,
      ...extra
    });
    if (this.entries.length > 180) {
      this.entries.pop();
    }
    this.dirty = true;
  }
  input(history, world) {
    if (!this.enabled) {
      return;
    }
    for (const inputEvent of history) {
      this.add(inputEvent.source, `${ inputEvent.key } ${ inputEvent.edge }`, inputEvent.action, {
        state: world.player.state,
        stamina: +world.player.stamina.toFixed(2),
        raw: inputEvent
      });
    }
  }
  event(combatEvent, world) {
    if (!this.enabled) {
      return;
    }
    const extra = {
      state: world.player.state,
      stamina: +world.player.stamina.toFixed(2),
      simulationTime: +world.clock.toFixed(3),
      weapon: world.player.weapon,
      twoHand: world.player.twoHand,
      load: world.player.load
    };
    const motionName = motion => ['light', 'heavy', 'running', 'jump', 'retreat', 'shieldPoke'].includes(motion) ? `${ WEAPONS[world.player.weapon].label } ${ names[motion] || motion } ${ world.player.twoHand ? '2H' : '1H' }` : {
      item: 'アイテム使用',
      cast: '詠唱',
      dead: '死亡',
      stagger: '被弾仰け反り',
      guardbreak: 'ガード崩れ',
      poise: '強靭',
      blossom: '緑花草',
      fire: '炎付与',
      lightning: '雷付与',
      magic: '魔法付与',
      ironflesh: '鉄の体',
      defense: '魔法防護'
    }[motion] || names[motion] || motion;
    if (combatEvent.type === 'inputQueued') {
      this.add('SIM', names[combatEvent.action] || combatEvent.action, '予約', extra);
    }
    if (combatEvent.type === 'inputExpired') {
      this.add('SIM', names[combatEvent.action] || combatEvent.action, `失効 / ${ combatEvent.state }`, extra);
    }
    if (combatEvent.type === 'inputReplaced') {
      this.add('SIM', names[combatEvent.action] || combatEvent.action, '別入力で上書き', extra);
    }
    if (combatEvent.type === 'actionRejected') {
      this.add('SIM', '実行不可', combatEvent.reason, extra);
    }
    if (combatEvent.type === 'stateChanged') {
      this.add('SIM', `${ combatEvent.previous } → ${ combatEvent.state }`, `${ Math.round(combatEvent.duration * 30) }f`, extra);
    }
    if (combatEvent.type === 'attackStart' && combatEvent.label) {
      this.add('ENEMY', combatEvent.label, '黒騎士 / 攻撃開始', extra);
    }
    if (combatEvent.type === 'motionStarted') {
      this.add('MOTION', motionName(combatEvent.motion), '開始', extra);
    }
    if (combatEvent.type === 'motionResult') {
      this.add('MOTION', motionName(combatEvent.motion), combatEvent.success ? '成功 / 完了' : `失敗 / ${ combatEvent.reason }`, extra);
    }
    if (combatEvent.type === 'motionConfirmed' && combatEvent.id === world.player.id) {
      this.add('SUCCESS', motionName(combatEvent.motion), combatEvent.result, extra);
    }
    if (combatEvent.type === 'locomotion') {
      this.add('MOTION', names[combatEvent.motion] || combatEvent.motion, '成功 / 動作中', extra);
    }
    if (combatEvent.type === 'itemSelected') {
      this.add('ITEM', combatEvent.item, '選択', extra);
    }
    if (combatEvent.type === 'itemUsed') {
      this.add('SUCCESS', motionName(combatEvent.item), 'アイテム使用成功', extra);
    }
    if (combatEvent.type === 'lock' || combatEvent.type === 'lockReleased') {
      this.add('SUCCESS', 'ロックオン', combatEvent.type === 'lock' ? '対象捕捉成功' : '解除成功', extra);
    }
    if (combatEvent.type === 'status' || combatEvent.type === 'bleed' || combatEvent.type === 'curse') {
      this.add('STATUS', combatEvent.status || combatEvent.type, '発症', extra);
    }
    if (['hit', 'block', 'parry', 'guardbreak'].includes(combatEvent.type)) {
      this.add('HIT', combatEvent.type, combatEvent.damage ? `${ combatEvent.damage } HP` : '成立', extra);
    }
  }
  update(frame, world) {
    if (!this.enabled) {
      return;
    }
    const player = world.player;
    $('debug-state').textContent = player.state;
    $('debug-frame').textContent = player.duration > 0 ? `${ (player.time * 30).toFixed(1) } / ${ (player.duration * 30).toFixed(0) } f` : `${ (player.time * 30).toFixed(1) } f`;
    $('debug-stamina').textContent = player.stamina.toFixed(1);
    $('debug-flags').textContent = world.invulnerable(player) ? 'INVULNERABLE' : player.guard ? 'GUARD' : world.buffer ? 'BUFFERED' : '—';
    $('debug-axes').textContent = `LS ${ frame.move.x.toFixed(2) }, ${ frame.move.y.toFixed(2) } / RS ${ frame.camera.x.toFixed(2) }, ${ frame.camera.y.toFixed(2) }`;
    if (this.dirty && performance.now() - this.lastRender > 70) {
      this.render();
    }
  }
  render() {
    this.lastRender = performance.now();
    this.dirty = false;
    const list = $('debug-history');
    list.replaceChildren();
    for (const entry of this.entries) {
      const row = document.createElement('li');
      row.className = `debug-${ entry.source.toLowerCase() }`;
      const time = document.createElement('time');
      time.textContent = entry.seconds.toFixed(2);
      const label = document.createElement('span');
      label.textContent = `${ entry.source }  ${ entry.label }`;
      const result = document.createElement('span');
      result.textContent = entry.result;
      row.append(time, label, result);
      list.append(row);
    }
    $('debug-count').textContent = `${ this.entries.length } EVENTS`;
  }
  save() {
    const blob = new Blob([JSON.stringify({
        version: 1,
        date: new Date().toISOString(),
        entries: [...this.entries].reverse()
      }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ember-input-${ new Date().toISOString().replaceAll(':', '-') }.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
