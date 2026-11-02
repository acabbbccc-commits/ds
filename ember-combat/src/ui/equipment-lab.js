import { attackFrame } from '../combat/attack-motion.js';
import {
  WEAPONS,
  SHIELDS
} from '../data/weapons.js';
import {
  MOVES,
  ENEMY_ACTIONS
} from '../data/moves.js';
import { ARMOR_SETS } from '../data/equipment.js';
import { reportEquipmentError } from './equipment-diagnostics.js';

export class EquipmentLab {
  constructor(world, start) {
    this.world = world;
    this.start = start;
    const button = this.button = document.createElement('button');
    button.id = 'equipment-lab-button';
    button.textContent = '装備・技IDを試す（開発用）';
    document.getElementById('black-knight-button').after(button);
    button.onclick = () => this.open();
    this.panel = document.createElement('aside');
    this.panel.id = 'equipment-lab';
    this.panel.hidden = true;
    this.panel.innerHTML = `<header><strong>装備・技IDテスト</strong><button id="equipment-lab-close">閉じる</button></header>
      <p>技はIDで実行します。7種の追加武器は通常プレイでもR1・R2の短押し／長押しに対応しています。</p>
      <label>使用者<select id="equipment-actor"></select></label>
      <label>武器<select id="equipment-weapon"></select></label><label>盾<select id="equipment-shield"></select></label>
      <label><input id="equipment-has-shield" type="checkbox" checked>盾を装備</label>
      <label>防具一式<select id="equipment-armor"></select></label>
      <label>持ち方<select id="equipment-hands"><option value="one">片手</option><option value="two">両手</option></select></label>
      <label>技ID<select id="equipment-move"></select></label>
      <div><button id="equipment-execute">実行</button><button id="equipment-stop">中断</button><button id="equipment-pause">一時停止</button></div>
      <label>再生速度<select id="equipment-speed"><option value="1">1倍</option><option value="0.25">0.25倍</option></select></label>
      <label><input id="equipment-collision" type="checkbox">判定範囲を表示</label>
      <output id="equipment-status" aria-live="polite"></output>`;
    document.body.append(this.panel);
    this.$ = id => this.panel.querySelector(`#equipment-${ id }`);
    for (const [field, catalog] of [['weapon',WEAPONS], ['shield',SHIELDS], ['armor',ARMOR_SETS]]) {
      this.$(field).replaceChildren(...Object.entries(catalog).map(([id, v]) => new Option(v.label, id)));
    }
    this.$('actor').onchange = () => this.refresh();
    for (const field of ['weapon', 'shield', 'armor', 'hands', 'has-shield']) {
      this.$(field).onchange = () => {
        const a = this.actor;
        try {
          world.equip(a, {
            weapon: this.$('weapon').value,
            shield: this.$('shield').value,
            armorSet: this.$('armor').value,
            twoHand: this.$('hands').value === 'two',
            hasShield: this.$('has-shield').checked
          });
          this.refresh();
        } catch (error) {
          reportEquipmentError(error, world);
        }
      };
    }
    this.$('execute').onclick = () => this.execute(this.$('move').value);
    this.$('stop').onclick = () => {
      world.setState(this.actor, 'idle');
      this.actor.visualJump = 0;
    };
    this.$('pause').onclick = () => {
      world.equipmentPaused = !world.equipmentPaused;
      this.$('pause').textContent = world.equipmentPaused ? '再開' : '一時停止';
    };
    this.$('speed').onchange = () => {
      world.timeScale = Number(this.$('speed').value);
    };
    this.$('collision').onchange = () => {
      world.showAttackCollision = this.$('collision').checked;
    };
    this.panel.querySelector('#equipment-lab-close').onclick = () => {
      this.panel.hidden = true;
      world.equipmentPaused = false;
      world.showAttackCollision = false;
      world.timeScale = 1;
    };
  }
  get actor() {
    return this.$('actor').value === 'player' ? this.world.player : this.world.enemies[Number(this.$('actor').value)] || this.world.player;
  }
  open() {
    this.start();
    const w = this.world;
    w.aiFrozen = true;
    w.player.hp = w.player.maxHp = 30000;
    this.$('actor').replaceChildren(new Option('プレイヤー', 'player'), ...w.enemies.map((a, i) => new Option(`${ a.type } / ${ a.id }`, String(i))));
    this.panel.hidden = false;
    this.refresh();
  }
  refresh() {
    this.notice = '';
    const a = this.actor;
    this.$('weapon').value = a.weapon;
    this.$('shield').value = a.shield;
    this.$('armor').value = a.armorSet;
    this.$('hands').value = a.twoHand ? 'two' : 'one';
    this.$('has-shield').checked = a.hasShield;
    const ids = [
      ...WEAPONS[a.weapon].moveIds,
      ...!a.player ? Object.values(ENEMY_ACTIONS[a.type] || {}).filter(id => MOVES[id].weaponId === a.weapon) : []
    ];
    const moves = [...new Set(ids)].filter(id => MOVES[id].hands.includes(a.twoHand ? 'two' : 'one'));
    this.$('move').replaceChildren(...moves.map(id => new Option(`${ MOVES[id].label } / ${ id }`, id)));
    this.update();
  }
  execute(id) {
    try {
      const a = this.actor;
      if (!this.world.startMove(a, id)) {
        this.notice = this.world.events.findLast(e => e.type === 'actionRejected' && e.id === a.id)?.reason || '行動中のため実行できません';
      } else {
        this.notice = '';
      }
      this.update();
    } catch (error) {
      reportEquipmentError(error, this.world);
    }
  }
  update() {
    if (this.panel.hidden) {
      return;
    }
    const a = this.actor;
    const d = a.data;
    const frame = attackFrame(d, a.time);
    const stage = (d.windows || [d]).indexOf(frame) + 1;
    this.$('status').textContent = `${ this.notice ? '実行不可: ' + this.notice + '\n' : '' }${ a.type } / ${ WEAPONS[a.weapon].label }\n${ d.moveId || '待機' }\n${ frame.motionId || '—' }${ a.state === 'attack' ? ' / 第' + stage + '段' : '' } / ${ a.state } ${ a.time.toFixed(3) }秒\n物理防御 ${ a.defense } / 強靭 ${ a.maxPoise } / 重量 ${ a.load.toFixed(1) }%${ ARMOR_SETS[a.armorSet]?.balanceStatus === 'provisional' ? '\n防具性能は騎士一式を仮使用。取得方法は未確定。' : '' }`;
  }
}
