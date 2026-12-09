import { RangedParryDisplay } from './ranged-parry.js';
import { waveLabel } from '../data/waves.js';
import {
  WEAPONS,
  SHIELDS,
  ENEMIES,
  rollClass
} from '../data/combat.js';
import { WAVE_COUNTS } from '../combat/world.js';
import { ParryGauge } from './parry-gauge.js';
import { createComboGauge } from './combo-gauge.js';
import { updateWeaponIcon } from './weapon-icons.js';
import { updateShieldIcon } from './shield-icons.js';
import { updateArmorIcon } from './armor-icons.js';
import { ARMOR_SETS } from '../data/equipment.js';
const $ = id => document.getElementById(id);

export class HUD {
  constructor(options = {}, input = null) {
    this.parryGauge = new ParryGauge($('parry-gauge'), options);
    this.comboGauge = createComboGauge(document, input);
    this.rangedParry = new RangedParryDisplay(document, this);
    this.hpTrail = 1;
    this.stTrail = 1;
    this.lastHP = 1;
    this.lastST = 1;
    this.hpDelay = 0;
    this.stDelay = 0;
    this.flash = 0;
    this.numbers = [];
    this.enemyEls = new Map();
  }
  reset(...args) {
    return this.witchMode ? this.witchMode.reset.apply(this, args) : this.resetDefault(...args);
  }
  resetDefault(world) {
    this.rangedParry.reset(world);
    this.parryGauge.hide();
    this.comboGauge?.update(null, null, false);
    this.stunGauge?.update(world, false);
    this.hpTrail = 1;
    this.stTrail = 1;
    this.flash = 0;
    this.lastHP = 1;
    this.lastST = 1;
    this.numbers = [];
    $('damage-numbers').replaceChildren();
    $('enemy-labels').replaceChildren();
    this.enemyEls.clear();
    this.syncEnemies(world);
    this.updateWave(world);
  }
  syncEnemies(world) {
    for (const enemy of world.enemies) {
      if (this.enemyEls.has(enemy.id)) {
        continue;
      }
      const healthElement = document.createElement('div');
      healthElement.className = 'enemy-health';
      const enemyName = document.createElement('span');
      enemyName.textContent = ENEMIES[enemy.type].label;
      const healthBar = document.createElement('i');
      healthElement.append(enemyName, healthBar);
      $('enemy-labels').append(healthElement);
      this.enemyEls.set(enemy.id, healthElement);
    }
  }
  updateWave(world) {
    $('wave-status').hidden = !world.waveMode;
    $('wave-status').textContent = world.waveMode ? `${ waveLabel(world.waveDifficulty, world.waveStage) } · WAVE ${ world.wave } / ${ WAVE_COUNTS.length } · 残り ${ world.live().length }体` : '';
  }
  addDamageNumber(actor, text, className = 'damage-number', impact = null) {
    const el = document.createElement('span');
    el.className = className;
    el.textContent = text;
    $('damage-numbers').append(el);
    const number = { el, actor, impact, t: 0, offsetX: 0, offsetY: 0, lifetime: 1.3 };
    this.numbers.push(number);
    return number;
  }
  removeDamageNumber(index) {
    this.numbers[index].el.remove();
    this.numbers.splice(index, 1);
  }
  event(combatEvent, world, scene) {
    const comboTotal = combatEvent.type === 'comboTotal';
    if (combatEvent.type === 'hit' || comboTotal) {
      const combatant = [
        world.player,
        ...world.enemies
      ].find(a => a.id === combatEvent.id);
      if (combatant) {
        const className = 'damage-number' + (comboTotal ? ' critical combo-total' : combatEvent.critical ? ' critical' : '');
        const text = comboTotal ?
          `合計 ${Math.round(combatEvent.damage).toLocaleString()} (${combatEvent.hits} HIT)` : combatEvent.damage;
        const impact = comboTotal || combatEvent.critical ? {
          x: combatEvent.x - Math.sin(combatEvent.impactAngle || 0) * 0.3,
          y: combatEvent.y + (comboTotal ? 0.9 : 0),
          z: combatEvent.z - Math.cos(combatEvent.impactAngle || 0) * 0.3
        } : null;
        this.addDamageNumber(combatant, text, className, impact);
      }
      if (!comboTotal && combatEvent.id === world.player.id) {
        this.flash = 0.65;
      }
    }
  }
  update(...args) {
    return this.witchMode ? this.witchMode.update.apply(this, args) : this.updateDefault(...args);
  }
  updateDefault(deltaTime, world, scene, active = true, rangedCue = null) {
    this.syncEnemies(world);
    this.updateWave(world);
    rangedCue = this.rangedParry.update(world, scene, active, this.parryGauge.options.parryGauge !== false) || rangedCue;
    const preview = world.knightDrill?.mode === 'preview' || world.enemyDrill?.mode === 'preview';
    const combo = world.comboState;
    const showCombo = active && !preview && !world.finished && world.player.hp > 0 && !!combo?.session;
    this.comboGauge?.update(combo?.session, combo?.config, showCombo);
    this.parryGauge.update(world, active && !preview && !showCombo, rangedCue);
    this.stunGauge?.update(world, active && !preview && !showCombo, !this.parryGauge.el.hidden);
    const player = world.player;
    const healthRatio = player.hp / player.maxHp;
    const staminaRatio = Math.max(0, player.stamina / player.maxStamina);
    updateArmorIcon($('armor-icon'), player.armorSet);
    if ($('armor-name')) {
      $('armor-name').textContent = ARMOR_SETS[player.armorSet].label + ' · 十字↑で切替';
    }
    if (healthRatio < this.lastHP) {
      this.hpDelay = 0.5;
    }
    if (staminaRatio < this.lastST) {
      this.stDelay = 0.5;
    }
    this.hpDelay -= deltaTime;
    this.stDelay -= deltaTime;
    if (this.hpDelay <= 0) {
      this.hpTrail += (healthRatio - this.hpTrail) * Math.min(1, deltaTime * 3);
    }
    if (this.stDelay <= 0) {
      this.stTrail += (staminaRatio - this.stTrail) * Math.min(1, deltaTime * 5);
    }
    if (healthRatio > this.hpTrail) {
      this.hpTrail = healthRatio;
    }
    if (staminaRatio > this.stTrail) {
      this.stTrail = staminaRatio;
    }
    $('hp-fill').style.transform = `scaleX(${ healthRatio })`;
    $('hp-trail').style.transform = `scaleX(${ this.hpTrail })`;
    $('stamina-fill').style.transform = `scaleX(${ staminaRatio })`;
    $('stamina-trail').style.transform = `scaleX(${ this.stTrail })`;
    $('stamina-fill').parentElement.classList.toggle('low', staminaRatio < 0.2);
    this.lastHP = healthRatio;
    this.lastST = staminaRatio;
    $('hp-number').textContent = `${ Math.ceil(player.hp) } / ${ player.maxHp }`;
    $('stance-label').textContent = player.twoHand ? '両手持ち' : '片手持ち';
    updateWeaponIcon($('weapon-icon'), player.weapon);
    updateShieldIcon($('shield-icon'), player.shield);
    $('shield-name').textContent = SHIELDS[player.shield].label + ' · 十字← / Zで切替';
    $('weapon-name').textContent = WEAPONS[player.weapon].label + (player.weaponLevels ? ' Lv.' + player.weaponLevels[player.weapon] : '');
    $('roll-label').textContent = `${ {
      light: '軽量',
      medium: '中量',
      heavy: '重量'
    }[rollClass(player.load)] || '重量過多' }装備 · ${ player.load }%`;
    $('shield-slot').style.opacity = player.twoHand ? 0.35 : 1;
    $('flasks').textContent = world.flasks;
    $('flask-label').textContent = 'エスト瓶';
    $('souls').textContent = world.totalSouls.toLocaleString();
    $('stamina-buff').hidden = !(player.ring === 'chloranthy');
    const statuses = [
      [
        'bleed',
        player.bleed,
        0
      ],
      [
        'poison',
        player.poisonBuild || 0,
        player.poison || 0
      ],
      [
        'toxic',
        player.toxicBuild || 0,
        player.toxic || 0
      ]
    ];
    for (const [id, build, active] of statuses) {
      const element = $(`status-${ id }`);
      element.hidden = build < 0.1 && active <= 0;
      element.querySelector('i').style.width = `${ active > 0 ? 100 : build }%`;
      element.querySelector('span').textContent = {
        bleed: '出血',
        poison: '毒',
        toxic: '猛毒'
      }[id] + (active > 0 ? ' 発症中' : ' 蓄積');
    }
    $('combat-message').textContent = world.clock < world.messageUntil ? world.message : '';
    this.flash = Math.max(0, this.flash - deltaTime * 2);
    $('damage-flash').style.opacity = this.flash + (healthRatio < 0.2 && healthRatio > 0 ? 0.2 + Math.sin(world.clock * 7) * 0.1 : 0);
    for (const enemy of world.enemies) {
      const element = this.enemyEls.get(enemy.id);
      const screenPosition = scene.project(enemy, 2.5);
      element.hidden = preview || !screenPosition.visible || enemy.hp <= 0 || Math.hypot(enemy.x - player.x, enemy.z - player.z) > 11;
      element.style.left = `${ screenPosition.x }px`;
      element.style.top = `${ screenPosition.y }px`;
      element.querySelector('i').style.width = `${ Math.max(0, enemy.hp / enemy.maxHp) * 100 }%`;
    }
    $('reticle').hidden = !world.lock || preview;
    if (world.lock) {
      const screenPosition = scene.project(world.lock);
      $('reticle').style.left = `${ screenPosition.x }px`;
      $('reticle').style.top = `${ screenPosition.y }px`;
    }
    for (let i = this.numbers.length - 1; i >= 0; i--) {
      const damageNumber = this.numbers[i];
      damageNumber.t += deltaTime;
      const screenPosition = scene.project(damageNumber.impact || damageNumber.actor, damageNumber.impact ? 1.12 : 2.35);
      const x = screenPosition.x + damageNumber.offsetX;
      const popupX = damageNumber.impact ? Math.max(48, Math.min(innerWidth - 48, x)) : x;
      const popupY = screenPosition.y + damageNumber.offsetY - damageNumber.t * 26;
      damageNumber.el.style.left = `${ popupX }px`;
      damageNumber.el.style.top = `${ damageNumber.impact ? Math.max(40, Math.min(innerHeight - 48, popupY)) : popupY }px`;
      damageNumber.el.style.opacity = Math.min(1, (damageNumber.lifetime - damageNumber.t) * 3);
      if (damageNumber.t > damageNumber.lifetime) {
        this.removeDamageNumber(i);
      }
    }
  }
}
