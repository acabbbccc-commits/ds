import { WEAPONS } from '../data/combat.js';
import {
  weaponAttack,
  weaponPoise,
  weaponUpgradeCost,
  MAX_WEAPON_LEVEL
} from '../data/weapon-upgrades.js';
const $ = id => document.getElementById(id);

export class WeaponUpgradeMenu {
  constructor(progress, onChange) {
    this.progress = progress;
    this.onChange = onChange;
    for (const [id, w] of Object.entries(WEAPONS)) {
      const row = document.createElement('article');
      row.className = 'armor-card';
      const details = document.createElement('div');
      const name = document.createElement('h3');
      const stats = document.createElement('p');
      const button = document.createElement('button');
      name.textContent = w.label;
      stats.id = `upgrade-stats-${ id }`;
      button.dataset.upgradeWeapon = id;
      details.append(name, stats);
      row.append(details, button);
      $('weapon-upgrade-list').append(row);
      button.onclick = () => {
        if (progress.upgradeWeapon(id)) {
          onChange();
          this.refresh();
          $('weapon-upgrade-message').textContent = `${ w.label }をLv.${ progress.data.weaponLevels[id] }に強化しました。`;
        }
      };
    }
  }
  refresh() {
    const p = this.progress;
    $('weapon-upgrade-souls').textContent = p.data.souls.toLocaleString();
    $('weapon-upgrade-save-warning').hidden = !p.saveError;
    for (const id of Object.keys(WEAPONS)) {
      const level = p.data.weaponLevels[id];
      const max = level >= MAX_WEAPON_LEVEL;
      const cost = weaponUpgradeCost(level);
      $(`upgrade-stats-${ id }`).textContent = `Lv.${ level }${ max ? '' : ` → ${ level + 1 }` } · 攻撃力 ${ weaponAttack(id, level) }${ max ? '' : ` → ${ weaponAttack(id, level + 1) }` }`;
      $(`upgrade-stats-${ id }`).textContent += ` · 強靭削り ${ weaponPoise(id, level) }${ max ? '' : ` → ${ weaponPoise(id, level + 1) }` }`;
      const button = document.querySelector(`[data-upgrade-weapon="${ id }"]`);
      button.disabled = max || p.data.souls < cost;
      button.textContent = max ? '強化上限' : `${ cost.toLocaleString() } ソウルで強化`;
    }
  }
}
