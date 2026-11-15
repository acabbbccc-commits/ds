import {
  ATTRIBUTES,
  emptyAllocation,
  levelCost
} from '../core/progression.js';
import {
  ARMOR_SETS,
  RINGS,
  equipmentStats
} from '../data/equipment.js';
import { rollClass } from '../data/combat.js';
import { ArmorPreview } from './armor-preview.js';
const $ = id => document.getElementById(id);
const number = n => n.toLocaleString();
const rollName = load => ({
  light: '軽ロール',
  medium: '中ロール',
  heavy: '重ロール'
}[rollClass(load)] || '重量過多・回避不可');

export class ProgressionMenu {
  constructor(progress, onChange) {
    this.progress = progress;
    this.onChange = onChange;
    this.plan = emptyAllocation();
    this.tab = 'level';
    this.preview = new ArmorPreview($('armor-preview'));
    for (const [key, attributeDefinition] of Object.entries(ATTRIBUTES)) {
      const row = document.createElement('div');
      row.className = 'attribute-row';
      row.innerHTML = `<div><strong>${ attributeDefinition.label }</strong><small>1ポイント +${ attributeDefinition.gain } ${ attributeDefinition.unit }</small></div><output id="attribute-${ key }"></output><div class="attribute-buttons"><button data-attribute="${ key }" data-step="-1" aria-label="${ attributeDefinition.label }の割り振りを1戻す">−</button><span id="points-${ key }">0</span><button data-attribute="${ key }" data-step="1" aria-label="${ attributeDefinition.label }に1振る">＋</button></div>`;
      $('level-attributes').append(row);
    }
    for (const button of document.querySelectorAll('[data-attribute]')) {
      button.onclick = () => {
        this.plan[button.dataset.attribute] += Number(button.dataset.step);
        this.message('');
        this.refreshLevel();
      };
    }
    for (const button of document.querySelectorAll('[data-progress-tab]')) {
      button.onclick = () => this.selectTab(button.dataset.progressTab);
    }
    $('level-reset').onclick = () => {
      this.plan = emptyAllocation();
      this.refreshLevel();
      this.message('振り分けを戻しました。');
    };
    $('level-confirm').onclick = () => {
      if (this.progress.levelUp(this.plan)) {
        this.plan = emptyAllocation();
        this.changed(`レベル ${ this.progress.level } に成長しました。`);
      }
    };
    for (const [id, armor] of Object.entries(ARMOR_SETS)) {
      if (armor.balanceStatus === 'provisional') {
        continue;
      }
      const card = document.createElement('article');
      card.className = 'armor-card';
      card.innerHTML = `<div><h3>${ armor.label }</h3><p>${ armor.description }</p><dl><div><dt>最大HPボーナス</dt><dd>+${ armor.hpBonus }</dd></div><div><dt>強靭</dt><dd>${ armor.poise }</dd></div><div><dt>重量比</dt><dd>${ armor.load }%</dd></div></dl><small>頭・胴・腕・脚 セット一式</small></div><button data-buy-armor="${ id }"></button>`;
      card.querySelector('button').onclick = () => {
        if (this.progress.buyArmor(id)) {
          this.changed(`${ armor.label }を購入しました。着せ替え画面から装備できます。`);
        }
      };
      $('armor-shop').append(card);
    }
    for (const [id, ring] of Object.entries(RINGS)) {
      $('ring-select').add(new Option(ring.label, id));
    }
    $('armor-set-select').onchange = () => this.refreshEquipment();
    $('ring-select').onchange = () => this.refreshEquipment();
    $('equipment-confirm').onclick = () => {
      if (this.progress.equip($('armor-set-select').value, $('ring-select').value)) {
        this.changed('防具一式と指輪を変更しました。');
      }
    };
  }
  open() {
    this.plan = emptyAllocation();
    this.refresh();
    this.selectTab('level');
    this.message('');
  }
  changed(message) {
    this.onChange();
    this.refresh();
    this.message(message);
  }
  message(message) {
    $('progress-message').textContent = message;
  }
  selectTab(tab) {
    this.tab = tab;
    for (const button of document.querySelectorAll('[data-progress-tab]')) {
      button.setAttribute('aria-pressed', String(button.dataset.progressTab === tab));
    }
    for (const panel of document.querySelectorAll('[data-progress-panel]')) {
      panel.hidden = panel.dataset.progressPanel !== tab;
    }
    if (tab === 'equipment') {
      this.refreshEquipment();
    }
    this.message('');
  }
  refresh() {
    const p = this.progress;
    $('progress-level').textContent = p.level;
    $('progress-souls').textContent = number(p.data.souls);
    $('progress-save-warning').hidden = !p.saveError;
    for (const button of document.querySelectorAll('[data-buy-armor]')) {
      const id = button.dataset.buyArmor;
      const owned = p.data.ownedArmor.includes(id);
      button.disabled = owned || p.data.souls < ARMOR_SETS[id].price;
      button.textContent = owned ? '購入済み' : `${ number(ARMOR_SETS[id].price) } ソウルで購入`;
    }
    $('armor-set-select').replaceChildren(...p.data.ownedArmor.map(id => new Option(ARMOR_SETS[id].label, id)));
    $('armor-set-select').value = p.data.armor;
    $('ring-select').value = p.data.ring;
    this.refreshLevel();
    if (this.tab === 'equipment') {
      this.refreshEquipment();
    }
  }
  refreshLevel() {
    const p = this.progress;
    const allocationQuote = p.quote(this.plan);
    if (!allocationQuote) {
      return;
    }
    const before = p.stats();
    for (const [key, attributeDefinition] of Object.entries(ATTRIBUTES)) {
      const stat = key === 'vitality' ? 'maxHp' : key === 'endurance' ? 'maxStamina' : 'estusHeal';
      $(`attribute-${ key }`).textContent = `${ before[stat] } → ${ allocationQuote.stats[stat] }`;
      $(`points-${ key }`).textContent = `+${ this.plan[key] }`;
      const buttons = [...document.querySelectorAll(`[data-attribute="${ key }"]`)];
      buttons[0].disabled = this.plan[key] === 0;
      buttons[1].disabled = allocationQuote.attributes[key] >= attributeDefinition.cap || allocationQuote.cost + levelCost(allocationQuote.level) > p.data.souls;
    }
    $('level-preview').textContent = `${ p.level } → ${ allocationQuote.level }`;
    $('level-cost').textContent = number(allocationQuote.cost || levelCost(p.level)) + (allocationQuote.points ? '' : '（次の1レベル）');
    $('level-remaining').textContent = number(p.data.souls - allocationQuote.cost);
    $('level-confirm').disabled = !allocationQuote.points || !allocationQuote.affordable;
    $('level-reset').disabled = !allocationQuote.points;
  }
  refreshEquipment() {
    const id = $('armor-set-select').value;
    const ring = $('ring-select').value;
    const armor = ARMOR_SETS[id];
    if (!armor) {
      return;
    }
    const stats = equipmentStats(this.progress.stats(), id, ring);
    const current = equipmentStats(this.progress.stats(), this.progress.data.armor, this.progress.data.ring);
    $('ring-description').textContent = RINGS[ring].description;
    $('armor-preview-label').textContent = armor.label;
    const format = n => Number.isInteger(n) ? number(n) : n.toFixed(1);
    const rows = [
      ['最大HP', 'maxHp'],
      ['最大ST', 'maxStamina'],
      ['エスト回復量', 'estusHeal'],
      ['強靭', 'maxPoise'],
      ['重量比 %', 'load']
    ];
    $('equipment-stats').innerHTML = rows.map(([label, key]) => `<div><dt>${ label }</dt><dd>${ format(current[key]) } → ${ format(stats[key]) }</dd></div>`).join('');
    const regen = (45 + stats.staminaRegen + (ring === 'chloranthy' ? 20 : 0)) * (stats.load > 100 ? 0.7 : stats.load > 50 ? 0.8 : 1);
    $('equipment-warning').textContent = `最大HP +${armor.hpBonus} · ${ rollName(stats.load) } · ST回復 ${ format(regen) }/秒${ id === 'havel' && stats.load > 100 ? '。ハベルの指輪などで重量を軽減できます。' : '' }${ ring === 'ninja' && stats.load > 25 ? '。暗い木目の効果は軽装時のみ。' : '' }`;
    $('equipment-confirm').disabled = id === this.progress.data.armor && ring === this.progress.data.ring;
    try {
      this.preview.show(id);
    } catch {
      $('armor-preview-label').textContent = armor.label + '（3Dプレビューを利用できません）';
    }
  }
  update(clock) {
    if ($('progression-dialog').open && this.tab === 'equipment') {
      this.preview.update(clock);
    }
  }
}
