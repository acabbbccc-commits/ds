import {
  WEAPONS,
  ITEMS
} from '../data/combat.js';
const $ = id => document.getElementById(id);

export class QASetup {
  constructor(world, scene, hud, debug, restart, input) {
    this.world = world;
    this.scene = scene;
    this.hud = hud;
    this.debug = debug;
    this.restart = restart;
    this.input = input;
    for (const [value, w] of Object.entries(WEAPONS)) {
      const o = document.createElement('option');
      o.value = value;
      o.textContent = w.label;
      $('qa-weapon').append(o);
    }
    const addSelect = (id, label, values) => {
      const select = document.createElement('select');
      select.id = id;
      select.setAttribute('aria-label', label);
      for (const [value, text] of values) {
        const o = document.createElement('option');
        o.value = value;
        o.textContent = text;
        select.append(o);
      }
      $('qa-scene').before(select);
    };
    addSelect('qa-shield', '検証用盾', [['kite','中盾 / 100%'], ['cracked','小盾 / 65%'], ['tower','大盾 / 受け値82']]);
    addSelect('qa-ring', '検証用指輪', [
      ['none', '指輪なし'],
      ['ninja', '暗い木目 / 13f'],
      ['wolf', '狼 / 強靭+40'],
      ['hornet', '雀蜂 / 致命+30%'],
      ['chloranthy', 'クロランシー']
    ]);
    addSelect('qa-item', '検証用アイテム', ITEMS.map(i => [
      i.id,
      i.label
    ]));
    addSelect('qa-held', '検証用入力保持', [['none','入力保持なし'], ['forward','前移動を保持'], ['dash','前移動+Bを保持'], ['guard','LBガードを保持']]);
    addSelect('qa-speed', '検証速度', [['1','通常速度 1×'], ['0.25','スロー 0.25×'], ['0.5','スロー 0.5×']]);
    const exhausted = document.createElement('option');
    exhausted.value = 'exhausted';
    exhausted.textContent = 'ST枯渇 / 息切れ・行動拒否';
    $('qa-scene').append(exhausted);
    for (const [value, text] of [
        ['bleed', '出血攻撃 / 蓄積と発症'],
        ['poison', '毒攻撃 / 蓄積と発症'],
        ['toxic', '猛毒攻撃 / 蓄積と発症'],
        ['fire', '炎攻撃 / 被弾演出'],
        ['lightning', '雷攻撃 / 被弾演出'],
        ['magic', '魔法攻撃 / 被弾演出'],
        ['curse', '呪死 / 結晶化'],
        ['far', '遠距離 / ロック自動解除']
      ]) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = text;
      $('qa-scene').append(option);
    }
    $('qa-apply').onclick = () => this.apply();
  }
  apply() {
    this.restart();
    const w = this.world;
    const p = w.player;
    const fixture = $('qa-scene').value;
    w.reset({
      weapon: $('qa-weapon').value,
      load: +$('qa-load').value,
      shield: $('qa-shield').value,
      ring: $('qa-ring').value,
      encounter: fixture === 'group' ? 'group' : 'soldier-solo'
    });
    w.itemIndex = ITEMS.findIndex(i => i.id === $('qa-item').value);
    w.timeScale = +$('qa-speed').value;
    this.input.setTestLatch($('qa-held').value);
    const a = w.player;
    const e = w.enemies[0];
    a.x = 0;
    a.z = 2;
    a.angle = Math.PI;
    a.hp = 594;
    for (const enemy of w.enemies) {
      enemy.maxHp = 9999;
      enemy.hp = 9999;
      enemy.stamina = 95;
      enemy.maxStamina = 95;
      enemy.brain = 1.1;
      enemy.hasShield = false;
      enemy.x = 6;
      enemy.z = -4;
    }
    w.aiFrozen = true;
    if (fixture !== 'free' && fixture !== 'heal' && fixture !== 'group') {
      e.x = 0;
      e.z = 0.65;
      e.angle = 0;
    }
    if (fixture === 'rear') {
      e.angle = Math.PI;
    }
    if (fixture === 'shield') {
      e.hasShield = true;
      e.guard = true;
      e.state = 'guard';
      w.testShield = true;
    }
    if (['parry', 'guardbreak', 'poise', 'death'].includes(fixture)) {
      w.aiFrozen = false;
      w.testDrill = true;
      a.poise = 0;
      a.maxPoise = 0;
    }
    if (['bleed', 'poison', 'toxic', 'curse', 'fire', 'lightning', 'magic'].includes(fixture)) {
      w.aiFrozen = false;
      w.testDrill = true;
      if (['bleed', 'poison', 'toxic', 'curse'].includes(fixture)) {
        e.statusAttack = fixture;
        if (fixture === 'bleed') {
          a.bleed = 80;
        } else {
          a[fixture + 'Build'] = 80;
        }
      } else {
        e.buff = fixture;
        e.buffTimer = 999;
      }
    }
    if (fixture === 'guardbreak') {
      a.stamina = 5;
      a.regenDelay = 5;
    }
    if (fixture === 'poise') {
      a.poise = 21;
      a.maxPoise = 21;
    }
    if (fixture === 'death') {
      a.hp = 1;
    }
    if (fixture === 'heal') {
      a.hp = 200;
    }
    if (fixture === 'exhausted') {
      a.stamina = -10;
      a.regenDelay = 2.5;
      e.x = 6;
      e.z = -4;
    }
    if (fixture === 'far') {
      a.x = 0;
      a.z = 3;
      e.x = -9;
      e.z = -9;
    }
    if (fixture === 'group') {
      w.enemies.forEach((enemy, i) => {
        enemy.x = (i - 1) * 2.6;
        enemy.z = -1;
      });
    }
    this.scene.bind(w);
    this.hud.reset(w);
    this.debug.add('SETUP', fixture, '配置完了');
    $('qa-status').textContent = w.testDrill ? '敵は攻撃を繰り返します。間合い・判定は通常と共通。' : '敵AI停止中。キーで操作して判定・モーションを確認。';
    $('qa-apply').blur();
    document.querySelector('.debug-setup').open = false;
  }
}
