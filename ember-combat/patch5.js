import { PLAYER, ENEMIES, WEAPONS, SHIELDS, PARRY, rollClass } from './src/data/combat.js';
import { MOVES } from './src/data/moves.js';
import { ARMOR_SETS, RINGS, equipmentStats } from './src/data/equipment.js';
import { ATTRIBUTES } from './src/data/progression.js';
import { ATTACK_GAIN_PER_LEVEL, MAX_WEAPON_LEVEL } from './src/data/weapon-upgrades.js';
import { WeaponUpgradeMenu } from './src/ui/weapon-upgrade-menu.js';
import { installMethodLayer } from './src/core/method-layers.js';
import { isFrontalAttack } from './src/combat/parry-timing.js';
import { forward } from './src/core/math.js';
import { staminaRecoveryRate } from './src/combat/stamina.js';
import { advanceActorAction } from './src/combat/action-update.js';
import { advanceGroundedActor } from './src/combat/ground-motion.js';

export const PATCH5_ENEMY_HP = Object.freeze({
  hollow: 30, torch: 30, soldier: 40, hollowCrossbow: 40, spear: 40, axe: 40,
  balderSword: 70, balderRapier: 80, balderCrossbow: 70,
  heavyMace: 310, heavyGreatsword: 580,
  silverSword: 360, silverSpear: 360, silverGreatbow: 360, blackKnight: 650
});
export const PATCH5_REGION_HP = Object.freeze({
  balderSword: Object.freeze({ parish: 70, sens: 190 }),
  balderRapier: Object.freeze({ parish: 80, sens: 190 }),
  balderCrossbow: Object.freeze({ sens: 70 }),
  heavyMace: Object.freeze({ parish: 310, sens: 520 }),
  heavyGreatsword: Object.freeze({ painted: 580 }),
  silverSword: Object.freeze({ anor: 360 }),
  silverSpear: Object.freeze({ anor: 360 }),
  silverGreatbow: Object.freeze({ anor: 360 })
});
export const PATCH5_WEAPON_AR = Object.freeze({
  sword: 10, axe: 12, curved: 10, mace: 12, dagger: 8, spear: 10, greatsword: 14,
  blackKnightSword: 14, balderSideSword: 10, rapier: 8,
  heavyKnightMace: 12, heavyKnightGreatsword: 14, silverKnightSword: 10, silverKnightSpear: 10
});
export const PATCH5_PLAYER = Object.freeze({
  
  maxHp: 120, hpPerLevel: 10, estusHeal: 60, estusPerLevel: 6,
  havelHpBonus: 150,
  bossHp: 500, elementalBonus: 2
});
const LEGACY_AR_SCALE = 10 / 95;
const PLAYER_HP_SCALE = PATCH5_PLAYER.maxHp / 594;
const positiveDamage = amount => amount > 0 ? Math.max(1, Math.round(amount)) : 0;
const ratio = actor => actor.maxHp > 0 ? Math.max(0, Math.min(1, actor.hp / actor.maxHp)) : 0;
const format = value => Number.isInteger(value) ? value.toLocaleString() : Number(value.toFixed(2)).toLocaleString();

export function patch5WeaponAttack(id, level = 1) {
  const base = PATCH5_WEAPON_AR[id];
  if (base === undefined) throw new RangeError(`Unknown patch5 weapon: ${id}`);
  return base * (1 + ATTACK_GAIN_PER_LEVEL * (Math.max(1, Math.min(MAX_WEAPON_LEVEL, level)) - 1));
}

export function installPatch5(context) {
  if (context.patch5) return context.patch5;
  const { world, hud, scene, progressionMenu, equipmentLab, enemyPreview } = context;
  const doc = context.document || globalThis.document;
  const undo = [], layers = [], textUndo = [];
  const oldWeapons = Object.fromEntries(Object.entries(WEAPONS).map(([id, spec]) => [id, spec.ar]));
  const oldEnemyHp = Object.fromEntries(Object.entries(ENEMIES).map(([id, spec]) => [id, spec.hp]));
  const oldRegionHp = Object.fromEntries(Object.entries(ENEMIES).map(([id, spec]) =>
    [id, Object.fromEntries((spec.regions || []).map(region => [region.id, region.hp]))]));
  const tracked = new WeakSet();
  const poisonScale = new WeakMap();
  let installed = true;
  const layer = (target, name, implementation) => {
    if (target && typeof target[name] === 'function') layers.push(installMethodLayer(target, name, implementation));
  };
  const change = (target, key, value, remove = false) => {
    const descriptor = Object.getOwnPropertyDescriptor(target, key);
    undo.push(() => descriptor ? Object.defineProperty(target, key, descriptor) : delete target[key]);
    if (remove) delete target[key];
    else target[key] = value;
  };
  const text = (element, value) => {
    if (!element) return;
    const original = element.textContent;
    textUndo.push(() => { element.textContent = original; });
    element.textContent = value;
  };
  const armorBonus = id => ARMOR_SETS[id]?.hpBonus || 0;
  const favor = ring => ring === 'favor' ? 1.2 : 1;
  function statsWithArmor(base, armorId, ring) {
    const stats = equipmentStats(base, armorId, ring);
    stats.maxHp = Math.round((base.maxHp + armorBonus(armorId)) * favor(ring));
    delete stats.defense;
    return stats;
  }
  function stripDefense(actor) {
    delete actor.defense;
  }
  function resize(actor, maximum, fraction = ratio(actor)) {
    const alive = actor.hp > 0;
    actor.maxHp = maximum;
    actor.hp = alive ? Math.min(maximum, maximum * fraction) : 0;
  }
  function syncPlayer(actor = world.player, fraction = ratio(actor)) {
    if (!actor) return;
    const progress = world.progression || context.progression;
    const base = progress?.stats() || { maxHp: PLAYER.hp, estusHeal: PATCH5_PLAYER.estusHeal };
    let maximum = Math.round((base.maxHp + armorBonus(actor.armorSet)) * favor(actor.ring));
    if (actor.witchPlayer) maximum *= 0.25;
    resize(actor, maximum, fraction);
    actor.estusHeal = base.estusHeal;
    poisonScale.set(actor, PLAYER_HP_SCALE);
    stripDefense(actor);
    tracked.add(actor);
  }
  function normalizeEnemy(actor) {
    if (!actor) return;
    if (!tracked.has(actor)) {
      if (actor.isFinalBoss) resize(actor, PATCH5_PLAYER.bossHp);
      
      poisonScale.set(actor, (actor.isFinalBoss ? PATCH5_PLAYER.bossHp :
        PATCH5_REGION_HP[actor.type]?.[actor.region] || PATCH5_ENEMY_HP[actor.type] || actor.maxHp) /
        (actor.isFinalBoss ? 1500 : oldRegionHp[actor.type]?.[actor.region] || oldEnemyHp[actor.type] || actor.maxHp));
      actor.estusHeal = Math.ceil(300 * (poisonScale.get(actor) || PLAYER_HP_SCALE));
      tracked.add(actor);
    }
    stripDefense(actor);
  }
  function syncActors() {
    syncPlayer();
    for (const actor of world.enemies) normalizeEnemy(actor);
  }

  
  for (const [id, weapon] of Object.entries(WEAPONS)) change(weapon, 'ar', PATCH5_WEAPON_AR[id]);
  for (const [id, move] of Object.entries(MOVES)) {
    if (move.profile === 'basic') change(MOVES, id, Object.freeze({
      ...move,
      ar: move.ar * PATCH5_WEAPON_AR[move.weaponId] / oldWeapons[move.weaponId]
    }));
  }
  for (const [id, spec] of Object.entries(ENEMIES)) {
    change(spec, 'hp', PATCH5_ENEMY_HP[id]);
    change(spec, 'defense', undefined, true);
    for (const region of spec.regions || []) change(region, 'hp', PATCH5_REGION_HP[id][region.id]);
  }
  change(PLAYER, 'hp', PATCH5_PLAYER.maxHp);
  change(PLAYER, 'defense', undefined, true);
  change(ATTRIBUTES.vitality, 'base', PATCH5_PLAYER.maxHp);
  change(ATTRIBUTES.vitality, 'gain', PATCH5_PLAYER.hpPerLevel);
  change(ATTRIBUTES.estus, 'base', PATCH5_PLAYER.estusHeal);
  change(ATTRIBUTES.estus, 'gain', PATCH5_PLAYER.estusPerLevel);
  for (const [id, armor] of Object.entries(ARMOR_SETS)) {
    change(armor, 'defense', undefined, true);
    change(armor, 'hpBonus', id === 'havel' ? PATCH5_PLAYER.havelHpBonus : 0);
  }
  change(ARMOR_SETS.knight, 'description', '最初から所持。最大HPの基準となる中装。');

  
  for (const actor of world.enemies) {
    const hp = actor.isFinalBoss ? PATCH5_PLAYER.bossHp :
      PATCH5_REGION_HP[actor.type]?.[actor.region] || PATCH5_ENEMY_HP[actor.type];
    if (hp) resize(actor, hp);
    normalizeEnemy(actor);
  }
  syncPlayer();

  
  layer(world, 'emit', next => function(type, actor = this.player, extra = {}) {
    if (type === 'reset') syncActors();
    return next.call(this, type, actor, extra);
  });
  layer(world, 'reset', next => function(...args) {
    const result = next.apply(this, args);
    syncActors();
    syncWeaponDisplay();
    return result;
  });
  layer(world, 'spawnWave', next => function(...args) {
    const result = next.apply(this, args);
    for (const actor of this.enemies) normalizeEnemy(actor);
    return result;
  });
  layer(scene, 'bind', next => function(...args) {
    for (const actor of world.enemies) normalizeEnemy(actor);
    return next.apply(this, args);
  });
  layer(world, 'equip', next => function(actor, changes) {
    const fraction = ratio(actor);
    const result = next.call(this, actor, changes);
    if (result && actor.player) syncPlayer(actor, fraction);
    stripDefense(actor);
    return result;
  });
  layer(world, 'weaponAR', next => function(actor) {
    if (actor.witchPlayer) return Math.ceil(400 * LEGACY_AR_SCALE);
    if (actor.player) return patch5WeaponAttack(actor.weapon, actor.weaponLevels?.[actor.weapon] || 1);
    return oldWeapons[actor.weapon] || next.call(this, actor);
  });
  layer(world, 'restoreAfterBattle', next => function(...args) {
    const result = next.apply(this, args);
    stripDefense(this.player);
    return result;
  });

  
  layer(world, 'resolveHit', () => function(attacker, target, data, critical = false) {
    if (this.finished || target.hp <= 0) return false;
    if (target.player) stripDefense(target);
    else normalizeEnemy(target);
    const parryOpen = !critical && target.state === 'parry' && target.time >= PARRY.start &&
      target.time < PARRY.end && !data.unparryable;
    if (this.invulnerable(target, target.player && parryOpen ? attacker : null)) {
      if (target.player && target.state === 'roll' && !target.data.evaded) {
        target.data.evaded = true;
        this.emit('motionConfirmed', target, { motion: 'roll', result: '回避成功 / 無敵判定' });
      }
      return false;
    }
    const frontal = isFrontalAttack(target, attacker);
    if (!critical && target.type === 'balderRapier' && target.state === 'attack' && target.data.parryStance &&
      target.time >= target.data.parryOpen && target.time < target.data.parryClose && frontal && !data.unparryable) {
      this.setState(attacker, 'parried', 1.7, { parriedBy: target.id, counterAttacker: target });
      this.setState(target, 'idle');
      this.startKnightAttack(target, 'riposte');
      this.emit('parry', target);
      this.hitstop = 0.065;
      this.say('敵のパリィ — リポスト反撃');
      return true;
    }
    if (parryOpen && (target.player || frontal)) {
      this.setState(attacker, 'parried', attacker.canRiposte === false ? 1.2 : 2.6, { parriedBy: target.id });
      this.emit('parry', target);
      this.emit('motionConfirmed', target, { motion: 'parry', result: 'パリィ成功' });
      this.hitstop = 0.065;
      this.say(attacker.canRiposte === false ? 'パリィ成功 — 隙に通常攻撃' : 'パリィ成功 — RBで致命');
      return true;
    }
    let power = Math.max(0, Number.isFinite(data.ar) ? data.ar : 0);
    
    if (!attacker.player || attacker.witchPlayer && !critical) power *= LEGACY_AR_SCALE;
    if (!critical && target.guard && frontal && !data.unguardable) {
      const shield = target.twoHand ? { cut: 0.65, stability: 30 } : SHIELDS[target.shield];
      target.stamina = Math.max(target.player ? 0 : -50, target.stamina - data.staminaDamage * (1 - shield.stability / 100));
      target.regenDelay = target.player ? PLAYER.regenDelay : 0.65;
      if (target.player) this.staminaState.recovering = false;
      const chip = Math.max(0, Math.round(power * (1 - shield.cut)));
      target.hp = Math.max(0, target.hp - chip);
      const direction = forward(attacker.angle), slide = 0.35 * (1 - shield.stability / 100) + (data.guardKnockback || 0);
      target.x += direction.x * slide;
      target.z += direction.z * slide;
      if (target.stamina <= 0) {
        this.setState(target, 'guardbreak', 36 / 30);
        this.emit('guardbreak', target);
        this.say('ガードブレイク');
      } else {
        target.blockRecoil = 0.25;
        this.emit('block', target, { chip });
        if (target.player) this.emit('motionConfirmed', target, { motion: 'guard', result: 'ガード成功' });
        if (!data.continuous && !attacker.twoHand && WEAPONS[attacker.weapon].category !== 'greatsword') this.setState(attacker, 'recoil', 0.45);
      }
      this.hitstop = 0.04;
      if (target.hp <= 0) this.kill(target);
      return true;
    }
    if (target.state === 'guardbreak' || target.state === 'parried' && target.canRiposte === false ||
      target.state === 'roll' && target.time >= target.data.invincible) power *= 1.4;
    if (['fire', 'lightning', 'magic'].includes(attacker.buff)) power += PATCH5_PLAYER.elementalBonus;
    const amount = positiveDamage(power);
    target.hp = Math.max(0, target.hp - amount);
    target.poise -= data.poise;
    target.poiseTimer = 4;
    const stagger = target.poise <= 0;
    if (target.player && !stagger) this.emit('motionConfirmed', target, { motion: 'poise', result: '強靭維持成功 / 動作継続' });
    if (stagger && !critical) {
      this.setState(target, 'stagger', data.knockup ? 0.95 : data.kind === 'jump' ? 0.95 : 0.55);
      target.poise = target.maxPoise;
    }
    if (!critical && data.knockback) {
      const direction = forward(attacker.angle);
      target.x += direction.x * data.knockback;
      target.z += direction.z * data.knockback;
    }
    if (!critical && data.knockup) target.vy = data.knockup;
    target.bleed += data.bleed || 0;
    if (target.bleed >= 100) {
      target.bleed = 0;
      target.hp = Math.max(0, target.hp - Math.round(target.maxHp * 0.3));
      this.emit('bleed', target);
    }
    if (attacker.type === 'torch') this.emit('element', target, { element: 'fire' });
    if (attacker.statusAttack) {
      const key = attacker.statusAttack;
      if (key === 'bleed') target.bleed += 42;
      else target[`${key}Build`] = (target[`${key}Build`] || 0) + 42;
    }
    if (attacker.buff && attacker.buff !== 'none') this.emit('element', target, { element: attacker.buff });
    this.emit('hit', target, { damage: amount, critical, stagger, from: attacker.id, weapon: attacker.weapon,
      projectile: data.projectile, impactAngle: attacker.angle, damageType: data.damageType || 'normal' });
    if (attacker.player) this.emit('motionConfirmed', attacker, {
      motion: attacker.state === 'critical' ? attacker.data.kind : data.kind || 'light',
      result: critical ? '致命命中成功' : '命中成功'
    });
    this.hitstop = critical ? 0.067 : 0.035;
    if (target.hp <= 0) this.kill(target, attacker.player && critical && attacker.state === 'critical' && attacker.data.kind === 'riposte');
    return true;
  });

  
  function advanceStatus(actor, dt) {
    actor.time += dt;
    actor.walkPhase += actor.speed * dt * 3.7;
    actor.blockRecoil = Math.max(0, (actor.blockRecoil || 0) - dt);
    actor.poiseTimer -= dt;
    if (actor.poiseTimer <= 0) actor.poise = actor.maxPoise;
    actor.bleed = Math.max(0, actor.bleed - dt * 2.5);
    actor.regenDelay -= dt;
    actor.buffTimer = Math.max(0, (actor.buffTimer || 0) - dt);
    if (actor.buffTimer <= 0) actor.buff = 'none';
    for (const [status, rate] of [['poison', 3], ['toxic', 9]]) {
      const buildup = `${status}Build`;
      actor[buildup] = Math.max(0, (actor[buildup] || 0) - dt * 2);
      if (actor[buildup] >= 100) {
        actor[buildup] = 0;
        actor[status] = 45;
        world.emit('status', actor, { status });
      }
      if (actor[status] > 0 && actor.hp > 0 && !world.finished) {
        actor[status] = Math.max(0, actor[status] - dt);
        actor.hp = Math.max(0, actor.hp - dt * rate * (poisonScale.get(actor) || PLAYER_HP_SCALE));
        if (actor.hp <= 0) world.kill(actor);
      }
    }
    if (actor.curseBuild >= 100 && actor.hp > 0 && !world.finished) {
      actor.curseBuild = 0;
      actor.hp = 0;
      actor.cursed = true;
      world.emit('curse', actor);
      world.kill(actor);
    }
    if (actor.bleed >= 100 && !world.finished) {
      actor.bleed = 0;
      actor.hp = Math.max(0, actor.hp - actor.maxHp * 0.3);
      world.emit('bleed', actor);
      if (actor.hp <= 0) world.kill(actor);
    }
    if (actor.hp > 0 && actor.regenDelay <= 0 && ['idle', 'guard', 'stagger', 'parried'].includes(actor.state)) {
      actor.stamina = Math.min(actor.maxStamina, actor.stamina + staminaRecoveryRate(actor) * dt);
    }
    stripDefense(actor);
  }
  layer(world, 'updateActor', () => function(actor, dt) {
    if (!actor.player) normalizeEnemy(actor);
    this.riposteState.beforeActorUpdate(actor, dt);
    this.staminaState.beforeActorUpdate(actor, dt);
    advanceStatus(actor, dt);
    advanceActorAction(this, actor, dt);
    if (advanceGroundedActor(actor, this, dt)) this.emit('groundContact', actor, { weight: 'medium' });
    this.staminaState.afterActorUpdate(actor);
    this.riposteState.afterActorUpdate(actor);
  });

  
  layer(progressionMenu, 'refreshEquipment', () => function() {
    const armorId = doc.getElementById('armor-set-select').value;
    const ring = doc.getElementById('ring-select').value, armor = ARMOR_SETS[armorId];
    if (!armor) return;
    const stats = statsWithArmor(this.progress.stats(), armorId, ring);
    const current = statsWithArmor(this.progress.stats(), this.progress.data.armor, this.progress.data.ring);
    doc.getElementById('ring-description').textContent = RINGS[ring].description;
    doc.getElementById('armor-preview-label').textContent = armor.label;
    const rows = [['最大HP', 'maxHp'], ['最大ST', 'maxStamina'], ['エスト回復量', 'estusHeal'], ['強靭', 'maxPoise'], ['重量比 %', 'load']];
    doc.getElementById('equipment-stats').innerHTML = rows.map(([label, key]) =>
      `<div><dt>${label}</dt><dd>${format(current[key])} → ${format(stats[key])}</dd></div>`).join('');
    const regen = (45 + stats.staminaRegen + (ring === 'chloranthy' ? 20 : 0)) * (stats.load > 100 ? 0.7 : stats.load > 50 ? 0.8 : 1);
    doc.getElementById('equipment-warning').textContent =
      `最大HP +${armorBonus(armorId)} · ${rollClass(stats.load) || '重量過多'} · ST回復 ${format(regen)}/秒`;
    doc.getElementById('equipment-confirm').disabled = armorId === this.progress.data.armor && ring === this.progress.data.ring;
    try { this.preview.show(armorId); } catch { doc.getElementById('armor-preview-label').textContent = `${armor.label}（3Dプレビューを利用できません）`; }
  });
  layer(WeaponUpgradeMenu.prototype, 'refresh', next => function(...args) {
    const result = next.apply(this, args);
    for (const id of Object.keys(WEAPONS)) {
      const element = doc.getElementById(`upgrade-stats-${id}`), level = this.progress.data.weaponLevels[id];
      if (element) element.textContent = element.textContent.replace(/攻撃力 .*?(?= · 強靭削り)/,
        `攻撃力 ${format(patch5WeaponAttack(id, level))}${level >= MAX_WEAPON_LEVEL ? '' : ` → ${format(patch5WeaponAttack(id, level + 1))}`}`);
    }
    return result;
  });
  layer(equipmentLab, 'update', next => function(...args) {
    const result = next.apply(this, args), element = this.$('status');
    if (!this.panel.hidden) element.textContent = element.textContent.replace(/物理防御 .*? \/ 強靭/, `最大HP ${format(this.actor.maxHp)} / 強靭`);
    return result;
  });
  layer(context.blackTest, 'update', next => function(...args) {
    const result = next.apply(this, args), actor = this.knight();
    const element = doc.getElementById('knight-status');
    if (actor && element) element.textContent = element.textContent.replace(/ \/ 710(?= ·)/, ` / ${format(actor.maxHp)}`);
    return result;
  });
  layer(enemyPreview, 'updateReference', next => function(...args) {
    const result = next.apply(this, args), list = doc.getElementById('enemy-move-stats');
    for (const label of list?.querySelectorAll('dt') || []) {
      if (label.textContent !== '攻撃力') continue;
      const value = label.nextElementSibling;
      value.textContent = value.textContent.replace(/\d+(?:\.\d+)?/g, number => String(positiveDamage(Number(number) * LEGACY_AR_SCALE)));
    }
    return result;
  });
  function syncWeaponDisplay() {
    const select = doc?.getElementById('weapon-select'), element = doc?.getElementById('stat-ar');
    if (select && element && PATCH5_WEAPON_AR[select.value]) {
      element.textContent = format(patch5WeaponAttack(select.value, context.progression?.data.weaponLevels[select.value] || 1));
    }
  }
  const onChange = () => syncWeaponDisplay();
  doc?.addEventListener('change', onChange);
  layer(hud, 'update', next => function(...args) {
    const result = next.apply(this, args);
    
    if (world.player.witchPlayer) {
      const bar = doc.getElementById('hp-fill')?.parentElement;
      if (bar) bar.style.width = '25%';
    }
    return result;
  });
  for (const button of doc?.querySelectorAll('[data-buy-armor]') || []) {
    const armorId = button.dataset.buyArmor, card = button.closest('article');
    text(card?.querySelector('dt'), '最大HPボーナス');
    text(card?.querySelector('dd'), `+${armorBonus(armorId)}`);
    text(card?.querySelector('p'), ARMOR_SETS[armorId].description);
  }
  for (const key of ['vitality', 'estus']) {
    text(doc?.getElementById(`attribute-${key}`)?.closest('.attribute-row')?.querySelector('small'),
      `1ポイント +${ATTRIBUTES[key].gain} ${ATTRIBUTES[key].unit}`);
  }
  text(doc?.querySelector('.enemy-source-note'), 'HP・攻撃力は防御力なし版の換算値。盾の軽減・パリィ判定は維持。3Dと動作時間は資料をもとに制作した近似です。画像 © FromSoftware / Bandai Namco。');
  const notice = doc?.createElement('p');
  if (notice) {
    notice.id = 'patch5-status';
    notice.className = 'dialog-intro';
    notice.textContent = '防御力なし版 · 通常攻撃10 / 亡者兵士HP40';
    doc.getElementById('progression-button')?.before(notice);
  }
  syncWeaponDisplay();
  progressionMenu?.refresh();
  hud?.reset(world);

  context.patch5 = {
    enemyHp: PATCH5_ENEMY_HP, regionHp: PATCH5_REGION_HP, weaponAttack: patch5WeaponAttack, player: PATCH5_PLAYER,
    uninstall() {
      if (!installed) return;
      installed = false;
      doc?.removeEventListener('change', onChange);
      layers.reverse().forEach(remove => remove());
      undo.reverse().forEach(restore => restore());
      textUndo.reverse().forEach(restore => restore());
      notice?.remove();
      delete context.patch5;
      
      world.reset();
      scene?.bind(world);
      hud?.reset(world);
      progressionMenu?.refresh();
    }
  };
  return context.patch5;
}
