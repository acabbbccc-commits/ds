import { BLACK_KNIGHT_ATTACKS } from '../data/black-knight.js';
import { attackFrame } from '../combat/attack-motion.js';
import { attackRoot } from '../combat/attack-motion.js';
const $ = id => document.getElementById(id);

export class BlackKnightTest {
  constructor(world, scene, hud, input, debug, restart) {
    Object.assign(this, {
      world,
      scene,
      hud,
      input,
      debug,
      restart,
      previewTime: 0,
      paused: false
    });
    for (const [id, move] of Object.entries(BLACK_KNIGHT_ATTACKS)) {
      const option = document.createElement('option');
      option.value = id;
      option.textContent = move.label;
      $('knight-attack').append(option);
    }
    $('knight-attack').onchange = () => {
      this.replay();
      $('knight-attack').blur();
    };
    $('knight-mode').onchange = () => {
      this.replay();
      $('knight-mode').blur();
    };
    $('knight-speed').onchange = () => {
      world.timeScale = +$('knight-speed').value;
      $('knight-speed').blur();
    };
    $('knight-view').onchange = () => {
      if (world.knightDrill) {
        world.knightDrill.view = +$('knight-view').value;
      }
      $('knight-view').blur();
    };
    $('knight-replay').onclick = () => {
      this.replay();
      $('knight-replay').blur();
    };
    $('knight-reset').onclick = () => {
      this.restart();
      $('knight-reset').blur();
    };
    $('knight-pause').onclick = () => {
      this.paused = !this.paused;
      $('knight-pause').textContent = this.paused ? '再生' : '一時停止';
      $('knight-pause').blur();
    };
    $('knight-frame').onclick = () => {
      this.paused = true;
      this.previewTime = Math.min(this.previewTime + 1 / 30, this.knight()?.duration || 0);
      $('knight-pause').textContent = '再生';
      $('knight-frame').blur();
    };
    $('knight-time').oninput = () => {
      this.paused = true;
      this.previewTime = +$('knight-time').value;
      $('knight-pause').textContent = '再生';
    };
    $('knight-seek').oninput = () => {
      this.paused = true;
      this.previewTime = Math.max(0, Math.min(+$('knight-seek').value || 0, this.knight()?.duration || 0));
      $('knight-pause').textContent = '再生';
    };
  }
  knight() {
    return this.world.enemies.find(e => e.type === 'blackKnight');
  }
  reset() {
    if (!this.world.blackKnightMode) {
      $('black-knight-panel').hidden = true;
      return;
    }
    const mode = $('knight-mode').value;
    const attack = $('knight-attack').value;
    const speed = +$('knight-speed').value;
    this.world.reset({
      ...this.world.options,
      mode: 'blackKnight'
    });
    this.world.knightDrill = {
      mode,
      attack,
      view: +$('knight-view').value
    };
    this.world.timeScale = speed;
    this.input.setTestLatch('none');
    this.input.clear();
    this.world.player.x = 0;
    this.world.player.z = mode === 'combat' ? 4.6 : attack === 'running' ? 6 : attack === 'bash' ? 1.35 : 2.15;
    const enemy = this.knight();
    enemy.x = 0;
    enemy.z = 0;
    enemy.angle = 0;
    enemy.brain = 1;
    this.world.lock = enemy;
    this.previewTime = 0;
    this.paused = false;
    $('knight-pause').textContent = '一時停止';
    $('black-knight-panel').hidden = false;
    if (mode === 'preview') {
      this.world.startBlackKnightAttack(enemy, attack);
    }
    this.scene.bind(this.world);
    this.hud.reset(this.world);
    this.debug.add('SETUP', '黒騎士', mode === 'preview' ? 'モーション確認' : mode === 'repeat' ? '選択攻撃を反復' : '自由戦闘');
  }
  replay() {
    if (!this.world.blackKnightMode) {
      return;
    }
    const mode = $('knight-mode').value;
    this.restart();
    if (mode !== 'preview') {
      this.world.startBlackKnightAttack(this.knight(), $('knight-attack').value);
    }
  }
  update(deltaTime) {
    const w = this.world;
    const enemy = this.knight();
    $('black-knight-panel').hidden = !w.blackKnightMode;
    if (!w.blackKnightMode || !enemy) {
      return;
    }
    const preview = w.knightDrill?.mode === 'preview';
    $('knight-preview-controls').hidden = !preview;
    if (preview) {
      if (!this.paused) {
        this.previewTime = (this.previewTime + deltaTime * w.timeScale) % enemy.duration;
      }
      enemy.time = this.previewTime;
      enemy.z = attackRoot(enemy.data, enemy.time);
      $('knight-time').max = enemy.duration;
      $('knight-time').value = this.previewTime;
      $('knight-seek').max = enemy.duration;
      if (document.activeElement !== $('knight-seek')) {
        $('knight-seek').value = this.previewTime.toFixed(3);
      }
    }
    const d = attackFrame(enemy.data, enemy.time);
    const phase = enemy.state !== 'attack' ? enemy.state : enemy.time < d.windup ? '予備動作' : enemy.time < d.windup + d.active ? '攻撃判定' : '後隙';
    $('knight-status').textContent = `HP ${ Math.ceil(enemy.hp) } / ${ enemy.maxHp } · ${ enemy.data.label || '待機' } · ${ phase } ${ (enemy.time * 30).toFixed(1) }f`;
    $('knight-timing').textContent = preview ? `${ enemy.time.toFixed(2) } / ${ enemy.duration.toFixed(2) } 秒` : 'Q / LB ガード · R / LT パリィ · Tab / R3 ロック';
  }
}
