import { PLAYER_BALANCE, REFERENCE_WEAPON_AR, incomingAttackPower, normalizeEnemyMultiplier, positiveDamage } from '../data/combat-balance.js';
import { RangedParryState } from './ranged-parry.js';
import { STAMINA_MULTIPLIER } from '../data/ranged-parry.js';
import { RiposteState } from './riposte.js';
import { ComboState } from './combo.js';
import { BattleDamage } from './battle-damage.js';
import { CRITICAL_DURATION_SECONDS, CRITICAL_VICTIM_SECONDS } from '../data/critical.js';
import {
  actor,
  createPlayerForEncounter,
  applyKnightRegion
} from './actor.js';
import {
  encounterEnemyTypes,
  encounterSpawnPosition
} from './encounters.js';
export {
  actor
} from './actor.js';
import { StaminaState, createAttackStaminaBudget } from './stamina-rules.js';
import { advanceActorStatus } from './actor-status.js';
import { advanceActorAction } from './action-update.js';
import {
  basicMoveId,
  ATTACK_HOLD_SECONDS
} from '../data/weapons.js';
import {
  instantiateMove,
  enemyMoveId
} from '../data/moves.js';
import {
  validateActorEquipment,
  validateAllowedMove,
  validateExecution
} from './equipment-validation.js';
import {
  weaponAttack,
  weaponPoise
} from '../data/weapon-upgrades.js';
import {
  WAVE_DIFFICULTIES,
  WAVE_REGIONS,
  waveStage,
  waveCounts,
  waveEnemyTypes
} from '../data/waves.js';
import {
  PLAYER,
  WEAPONS,
  SHIELDS,
  ENEMIES,
  ROLLS,
  PARRY,
  rollClass
} from '../data/combat.js';
import {
  clamp,
  angleDelta,
  facing,
  distance,
  forward
} from '../core/math.js';
import { isFrontalAttack } from './parry-timing.js';
import { separateActors } from './actor-spacing.js';
import { advanceGroundedActor } from './ground-motion.js';
import { KNIGHT_ENEMIES } from '../data/knights.js';
import {
  knightAI,
  updateProjectiles
} from './knight-combat.js';
import {
  ARMOR_SETS,
  equipmentStats
} from '../data/equipment.js';
export const WAVE_COUNTS = Object.freeze([1, 1, 2, 2, 3, 3, 1]);

export class CombatWorld {
  constructor(options = {}) {
    this.options = options;
    this.events = [];
    this.clock = 0;
    this.hitstop = 0;
    this.lock = null;
    this.souls = 0;
    this.kills = 0;
    this.finished = false;
    this.dodgeHold = 0;
    this.buffer = null;
    this.comboState = new ComboState(this, options.combo);
    this.reset(options);
  }
  reset(...args) {
    return this.witchMode ? this.witchMode.reset.apply(this, args) : this.resetDefault(...args);
  }
  createEnemyActor(type, x, z, options) {
    return actor(type, x, z, options);
  }
  createEncounterEnemy(type, x, z, { knightRegion, healthMultiplier = 1, ...options }) {
    const enemy = this.createEnemyActor(type, x, z, options);
    applyKnightRegion(enemy, knightRegion);
    if (enemy.faction !== 'player') {
      const hpMultiplier = normalizeEnemyMultiplier(this.options.enemyHpMultiplier);
      if (healthMultiplier !== 1 || hpMultiplier !== 1) {
        enemy.maxHp = Math.max(1, Math.round(enemy.maxHp * healthMultiplier * hpMultiplier));
        enemy.hp = Math.round(enemy.hp * healthMultiplier * hpMultiplier);
      }
      enemy.enemyAttackMultiplier = normalizeEnemyMultiplier(this.options.enemyAttackMultiplier);
    }
    return enemy;
  }
  resetDefault(options = this.options) {
    this.comboState.reset();
    this.battleDamage = new BattleDamage(this);
    this.attackHolds = {};
    this.equipmentFault = null;
    this.pendingWeaponSwitches = 0;
    this.pendingShieldSwitches = 0;
    this.pendingArmorSwitches = 0;
    this.options = options;
    this.events = [];
    this.clock = 0;
    this.lock = null;
    this.hitstop = 0;
    this.souls = 0;
    this.kills = 0;
    this.finished = false;
    this.buffer = null;
    this.dodgeHold = 0;
    this.progression = options.progression || null;
    this.outcome = null;
    this.resultRestored = false;
    this.player = createPlayerForEncounter(options, this.progression);
    this.staminaState = new StaminaState(this);
    this.rangedParryState = new RangedParryState(this);
    this.riposteState = new RiposteState(this);
    this.blackKnightMode = options.mode === 'blackKnight';
    this.knightDrill = null;
    this.knightCatalogMode = options.mode === 'knight';
    this.enemyDrill = null;
    this.projectiles = [];
    this.nextProjectileId = 0;
    const enemyTypes = encounterEnemyTypes(options);
    this.enemies = enemyTypes.map((type, index) => {
      const {x, z, brain} = encounterSpawnPosition(index, enemyTypes.length);
      return this.createEncounterEnemy(type, x, z, { brain, knightRegion: options.knightRegion });
    });
    this.flasks = 5;
    this.timeScale = 1;
    this.message = '';
    this.messageUntil = 0;
    this.locomotion = 'idle';
    this.previousY = 0;
    this.forwardTap = -99;
    this.aiFrozen = false;
    this.testDrill = false;
    this.testShield = false;
    this.emit('reset');
    this.waveDifficulty = Object.hasOwn(WAVE_DIFFICULTIES, options.waveDifficulty) ? options.waveDifficulty : 'easy';
    this.waveStage = waveStage(options.waveStage);
    this.waveCounts = waveCounts(this.waveStage);
    this.waveMode = options.mode === 'wave';
    this.wave = 0;
    this.wavePending = false;
    if (this.waveMode) {
      this.enemies = [];
      this.spawnWave();
    }
  }
  spawnWave(healthMultiplier = 1) {
    if (this.finished || this.wave >= WAVE_COUNTS.length) {
      return;
    }
    const types = waveEnemyTypes(this.waveDifficulty, this.waveStage, this.wave++);
    this.battleDamage.startWave();
    const count = types.length;
    const towardCenter = Math.atan2(-this.player.x, -this.player.z);
    for (let i = 0; i < count; i++) {
      const type = types[i];
      const angle = towardCenter + (i - (count - 1) / 2) * Math.min(0.65, Math.PI / Math.max(1, count - 1));
      const x = clamp(this.player.x + Math.sin(angle) * 5, -6, 10.5);
      const z = clamp(this.player.z + Math.cos(angle) * 5, -10.5, 10.5);
      const enemy = this.createEncounterEnemy(type, x, z, {
        y: this.ground(x, z),
        angle: facing({
          x,
          z
        }, this.player),
        brain: 0.9 + i * 0.7,
        knightRegion: WAVE_REGIONS[type],
        healthMultiplier
      });
      this.enemies.push(enemy);
    }
    this.wavePending = false;
    this.lock = null;
    this.say(`ウェーブ ${ this.wave } / ${ WAVE_COUNTS.length }${ this.wave === WAVE_COUNTS.length ? ' — 黒騎士' : '' }`);
    this.emit('waveStarted', this.player, {
      wave: this.wave,
      count
    });
  }
  emit(...args) {
    return this.witchMode ? this.witchMode.emit.apply(this, args) : this.emitDefault(...args);
  }
  emitDefault(type, combatant = this.player, extra = {}) {
    this.events.push({
      type,
      id: combatant?.id,
      weapon: combatant?.weapon,
      actorType: combatant?.type,
      x: combatant?.x || 0,
      y: combatant?.y || 0,
      z: combatant?.z || 0,
      ...extra
    });
  }
  drainEvents() {
    return this.events.splice(0);
  }
  get totalSouls() {
    return this.progression?.data.souls ?? this.souls;
  }
  restoreAfterBattle() {
    if (!this.finished || this.resultRestored) {
      return false;
    }
    const player = this.player;
    player.hp = player.maxHp;
    player.stamina = player.maxStamina;
    player.poise = player.maxPoise;
    for (const key of [
        'bleed',
        'poison',
        'toxic',
        'poisonBuild',
        'toxicBuild',
        'curseBuild',
        'regenDelay',
        'buffTimer'
      ]) {
      player[key] = 0;
    }
    player.buff = 'none';
    player.cursed = false;
    this.flasks = 5;
    this.resultRestored = true;
    return true;
  }
  setState(...args) {
    return this.witchMode ? this.witchMode.setState.apply(this, args) : this.setStateDefault(...args);
  }
  setStateDefault(combatant, state, duration = 0, data = {}) {
    const previous = combatant.state;
    const oldData = combatant.data;
    const motions = [
      'attack',
      'roll',
      'backstep',
      'kick',
      'stance',
      'critical',
      'heal',
      'parry',
      'stagger',
      'guardbreak'
    ];
    if (combatant.player && motions.includes(previous) && previous !== state) {
      const motion = previous === 'attack' ? oldData.kind : previous === 'critical' ? oldData.kind : previous;
      const success = state === 'idle';
      this.emit('motionResult', combatant, {
        motion,
        success,
        reason: success ? 'モーション完了' : `${ state }で中断`,
        connected: oldData.hit instanceof Set ? oldData.hit.size : !!oldData.hit
      });
    }
    combatant.state = state;
    combatant.time = 0;
    combatant.duration = duration;
    combatant.data = data;
    combatant.guard = false;
    if (previous === 'attack' && oldData.restoreTwoHand !== undefined) {
      combatant.twoHand = oldData.restoreTwoHand;
    }
    if (combatant.player && previous !== state) {
      this.emit('stateChanged', combatant, {
        previous,
        state,
        duration
      });
      if (motions.includes(state)) {
        this.emit('motionStarted', combatant, { motion: state === 'attack' ? data.kind : state === 'critical' ? data.kind : state });
      }
    }
    this.riposteState.stateChanged(combatant, state, previous);
    if (state === 'parried') this.comboState.onParried(combatant);
  }
  spend(combatant, cost) {
    if (this.staminaState.blocked(combatant, 'spend')) return false;
    if (combatant.player ? combatant.stamina < cost : combatant.stamina <= 0) {
      if (combatant.player) this.emit('actionRejected', combatant, {
        reason: 'スタミナ不足', state: combatant.state, required: cost, available: combatant.stamina
      });
      return false;
    }
    combatant.stamina = Math.max(combatant.player ? 0 : -50, combatant.stamina - cost);
    combatant.regenDelay = combatant.player ? PLAYER.regenDelay : 0.65;
    if (combatant.player) {
      this.staminaState.recovering = false;
      this.staminaState.observe();
    }
    return true;
  }
  say(text) {
    this.message = text;
    this.messageUntil = this.clock + 2;
  }
  available(combatant) {
    return combatant.hp > 0 && ['idle', 'guard'].includes(combatant.state);
  }
  live() {
    return this.enemies.filter(combatant => combatant.hp > 0 && combatant.faction !== 'player');
  }
  attackTargets(combatant) {
    const faction = combatant.faction ?? (combatant.player ? 'player' : 'enemy');
    const targets = this.enemies.filter(target => target !== combatant && target.hp > 0 &&
      (target.faction ?? 'enemy') !== faction);
    if (!this.npcTeamBattle && faction !== 'player' && this.player.hp > 0) targets.unshift(this.player);
    return targets;
  }
  attackTarget(combatant) {
    let nearest = null;
    let nearestDistance = Infinity;
    for (const target of this.attackTargets(combatant)) {
      const gap = distance(combatant, target);
      if (gap < nearestDistance) {
        nearest = target;
        nearestDistance = gap;
      }
    }
    return nearest;
  }
  nearestLockTarget() {
    return this.live().filter(combatant => distance(combatant, this.player) < 18 && this.lineOfSight(this.player, combatant)).sort((combatant, otherCombatant) => distance(combatant, this.player) - distance(otherCombatant, this.player))[0] || null;
  }
  toggleLock() {
    if (this.lock) {
      this.lock = null;
      this.emit('lockReleased', this.player, { reason: '手動解除' });
      return;
    }
    this.lock = this.nearestLockTarget();
    if (this.lock) {
      this.emit('lock', this.lock);
    } else {
      this.emit('actionRejected', this.player, {
        reason: '対象なし / 距離・遮蔽',
        state: this.player.state
      });
    }
  }
  lineOfSight(combatant, otherCombatant) {
    for (let sampleIndex = 1; sampleIndex < 12; sampleIndex++) {
      const rayProgress = sampleIndex / 12;
      if (this.ground(combatant.x + (otherCombatant.x - combatant.x) * rayProgress, combatant.z + (otherCombatant.z - combatant.z) * rayProgress) > combatant.y + 1.2 + (otherCombatant.y - combatant.y) * rayProgress) {
        return false;
      }
    }
    return true;
  }
  switchLock(sign) {
    const list = this.live().filter(combatant => distance(combatant, this.player) < 18).sort((combatant, otherCombatant) => facing(this.player, combatant) - facing(this.player, otherCombatant));
    if (list.length < 2) {
      return;
    }
    this.lock = list[(list.indexOf(this.lock) + sign + list.length) % list.length];
    this.emit('lock', this.lock);
  }
  weaponAR(...args) {
    return this.witchMode ? this.witchMode.weaponAR.apply(this, args) : this.weaponARDefault(...args);
  }
  weaponARDefault(combatant) {
    return combatant.player ? weaponAttack(combatant.weapon, combatant.weaponLevels?.[combatant.weapon] || 1) : REFERENCE_WEAPON_AR[combatant.weapon];
  }
  startAttack(...args) {
    if (args[0] === this.comboState.session?.player) return false;
    return this.witchMode ? this.witchMode.startAttack.apply(this, args) : this.startAttackDefault(...args);
  }
  startAttackDefault(combatant, kind = 'light') {
    const riposteTarget = this.riposteState.attackTarget(combatant, kind);
    if (riposteTarget) return this.startCritical(combatant, riposteTarget, 'riposte') !== false;
    this.staminaState.observe();
    if (this.staminaState.isStunned(combatant) && !(kind === 'light' && this.staminaState.riposteOpening())) {
      this.staminaState.blocked(combatant, 'attack');
      return false;
    }
    if (!this.available(combatant)) {
      return false;
    }
    validateActorEquipment(combatant, { phase: 'start' });
    if (combatant.type === 'hollowCrossbow' && combatant.ranged) {
      return this.startKnightAttack(combatant, kind === 'light' ? 'shot' : kind);
    }
    if (combatant.type === 'blackKnight') {
      return this.startBlackKnightAttack(combatant, kind === 'light' ? 'combo' : kind === 'heavy' ? 'pound' : kind);
    }
    if (KNIGHT_ENEMIES[combatant.type]) {
      return this.startKnightAttack(combatant, kind === 'light' ? {
        balderSword: 'thrust',
        balderRapier: 'quickThrust',
        balderCrossbow: 'shot',
        heavyMace: 'swing',
        heavyGreatsword: 'swing',
        silverSword: 'thrust',
        silverSpear: 'lunge',
        silverGreatbow: 'greatShot'
      }[combatant.type] : kind);
    }
    if (combatant.player && kind === 'light') {
      const target = this.live().find(e => {
        if (Math.abs(combatant.y - e.y) >= 0.5) {
          return false;
        }
        if (e.state === 'parried') {
          return e.canRiposte !== false && distance(combatant, e) < 1.65 && Math.abs(angleDelta(combatant.angle, facing(combatant, e))) < 0.7 && Math.abs(angleDelta(e.angle, facing(e, combatant))) < 1.3;
        }
        return false;
      });
      if (target) {
        return this.startCritical(combatant, target, 'riposte') !== false;
      }
    }
    const mapping = WEAPONS[combatant.weapon].inputMapping;
    if (combatant.player && mapping !== 'legacy') {
      const id = kind === 'light' && combatant.twoHand && mapping.twoLight || mapping[kind];
      return id ? this.startMove(combatant, id) : false;
    }
    const combo = this.clock < combatant.comboUntil ? combatant.combo : 0;
    return this.startMove(combatant, basicMoveId(combatant.weapon, kind === 'light' && combatant.guard && combatant.weapon === 'spear' && !combatant.twoHand ? 'shieldPoke' : kind, combatant.twoHand, combo));
  }
  equip(...args) {
    return this.witchMode ? this.witchMode.equip.apply(this, args) : this.equipDefault(...args);
  }
  equipDefault(combatant, changes) {
    if (this.staminaState.blocked(combatant, 'equip')) return false;
    const candidate = {
      ...combatant,
      ...changes
    };
    validateActorEquipment(candidate, { phase: 'equip' });
    if (combatant.state === 'attack') {
      this.setState(combatant, 'idle');
    }
    const hpFraction = combatant.maxHp > 0 ? combatant.hp / combatant.maxHp : 0;
    const baseHp = combatant.maxHp / (combatant.witchPlayer ? 0.25 : 1) / (combatant.ring === 'favor' ? 1.2 : 1) - (ARMOR_SETS[combatant.armorSet]?.hpBonus || 0);
    Object.assign(combatant, changes);
    if (combatant.player) {
      this.attackHolds = {};
    }
    if (changes.weapon) {
      combatant.ranged = false;
    }
    combatant.combo = 0;
    combatant.comboUntil = 0;
    combatant.guard = false;
    combatant.visualJump = 0;
    if (changes.armorSet && combatant.player) {
      Object.assign(combatant, equipmentStats(this.progression?.stats() || {
        maxHp: baseHp,
        maxStamina: this.rangedParryState.baseMaxStamina / (combatant.ring === 'favor' ? 1.2 : 1),
        estusHeal: combatant.estusHeal || PLAYER_BALANCE.estusHeal
      }, combatant.armorSet, combatant.ring));
      this.rangedParryState.baseMaxStamina = combatant.maxStamina;
      combatant.maxStamina *= STAMINA_MULTIPLIER ** this.rangedParryState.stages;
      combatant.poise = combatant.maxPoise;
      combatant.hp = combatant.maxHp * hpFraction;
    }
    combatant.hp = Math.min(combatant.hp, combatant.maxHp);
    combatant.stamina = Math.min(combatant.stamina, combatant.maxStamina);
    this.emit('equipmentChanged', combatant, changes);
    return true;
  }
  startMove(combatant, moveId) {
    if (this.staminaState.blocked(combatant, 'attack')) return false;
    const definition = validateAllowedMove(combatant, moveId, { phase: 'start' });
    if (this.equipmentFault || !this.available(combatant)) {
      return false;
    }
    const previousHand = combatant.twoHand;
    const required = definition.twoHanded;
    if (!definition.hands.includes(!combatant.player && required ? 'two' : combatant.twoHand ? 'two' : 'one')) {
      this.emit('actionRejected', combatant, {
        reason: '技の持ち方条件に適合しません',
        moveId
      });
      return false;
    }
    if (definition.requiresShield && !combatant.hasShield) {
      this.emit('actionRejected', combatant, {
        reason: '盾が必要な技です',
        moveId
      });
      return false;
    }
    const data = instantiateMove(definition, combatant);
    const budget = combatant.player ? createAttackStaminaBudget(combatant, moveId, data.cost) : null;
    if (combatant.player) {
      const arScale = this.weaponAR(combatant) / WEAPONS[combatant.weapon].ar;
      const poiseScale = weaponPoise(combatant.weapon, combatant.weaponLevels?.[combatant.weapon] || 1) / WEAPONS[combatant.weapon].poise;
      for (const frame of [
          data,
          ...data.windows || []
        ]) {
        frame.ar *= arScale * (budget.halfPower ? 0.5 : 1);
        frame.poise *= poiseScale;
      }
    } else if (data.profile === 'basic') {
      data.ar = ENEMIES[combatant.type].ar * (data.kind === 'heavy' ? 1.15 : 1);
      data.windup += 0.3;
      data.recovery += 0.25;
      data.duration = data.windup + data.active + data.recovery;
    }
    if (combatant.player || data.profile === 'basic') {
      if (!this.spend(combatant, budget ? budget.perHit : data.cost)) {
        return false;
      }
    }
    if (budget) {
      data.cost = budget.total;
      if (data.windows) {
        data.staminaBudget = { perHit: budget.perHit, paid: 1 };
        for (const frame of data.windows) frame.cost = budget.perHit;
      }
    }
    if (!combatant.player) {
      if (required) {
        combatant.twoHand = true;
      }
      data.restoreTwoHand = previousHand;
      if (!data.switchToMelee) {
        combatant.ranged = !!data.projectile;
        if (combatant.ranged) {
          combatant.hasShield = false;
        }
      }
    }
    const shieldPoke = !!definition.shieldPoke;
    this.setState(combatant, 'attack', data.duration, {
      ...data,
      shieldPoke
    });
    combatant.guard = shieldPoke;
    combatant.speed = 0;
    if (shieldPoke && combatant.player) {
      this.emit('motionConfirmed', combatant, {
        motion: 'shieldPoke',
        result: '盾チク開始成功'
      });
    }
    if (data.profile === 'basic') {
      combatant.combo = 1 - data.combo;
      combatant.comboUntil = this.clock + 1.5;
    }
    this.emit('attackStart', combatant, {
      kind: data.attackId || data.kind,
      moveId,
      motionId: data.motionId,
      motion: data.motion,
      label: data.label
    });
    this.staminaState.observe();
    return true;
  }
  startBlackKnightAttack(combatant, id) {
    return this.startMove(combatant, enemyMoveId('blackKnight', id));
  }
  startKnightAttack(combatant, id) {
    const started = this.startMove(combatant, enemyMoveId(combatant.type, id));
    if (started && !combatant.data.switchToMelee) {
      combatant.hasShield = !combatant.ranged && (ENEMIES[combatant.type].shield || combatant.rangedModel === 'greatbow');
    }
    return started;
  }
  stopForEquipmentError(error) {
    if (this.equipmentFault) {
      return;
    }
    this.equipmentFault = error;
    this.buffer = null;
    for (const combatant of [
        this.player,
        ...this.enemies
      ]) {
      combatant.speed = 0;
    }
    this.emit('equipmentError', this.player, { error: error.toJSON?.() || { message: error.message } });
  }
  startParry(combatant) {
    this.staminaState.observe();
    if (!this.available(combatant) || !combatant.witchPlayer && (combatant.twoHand || !combatant.hasShield || SHIELDS[combatant.shield].noParry)) {
      return false;
    }
    if (!combatant.player && !this.spend(combatant, 10)) {
      return false;
    }
    this.setState(combatant, 'parry', PARRY.duration, { stunParry: this.staminaState.isStunned(combatant) });
    this.emit('parrySwing', combatant);
    return true;
  }
  startCritical(...args) {
    if (args[0] === this.comboState.session?.player && !this.comboState.startingFinisher) return false;
    return this.witchMode ? this.witchMode.startCritical.apply(this, args) : this.startCriticalDefault(...args);
  }
  startCriticalDefault(combatant, target, kind) {
    if (kind !== 'riposte') return false;
    if (!this.staminaState.allowsCritical(combatant, target, kind)) return false;
    if (kind === 'riposte' && target.canRiposte === false) {
      return false;
    }
    const approach = this.riposteState.prepareCritical(combatant, target, kind);
    const targetForward = forward(target.angle);
    combatant.angle = target.angle + Math.PI;
    const weapon = WEAPONS[combatant.weapon];
    combatant.x = target.x + targetForward.x * weapon.criticalSpacing;
    combatant.z = target.z + targetForward.z * weapon.criticalSpacing;
    this.setState(combatant, 'critical', CRITICAL_DURATION_SECONDS, {
      target,
      kind,
      criticalMotion: weapon.criticalMotion,
      hit: false
    });
    this.setState(target, 'victim', CRITICAL_VICTIM_SECONDS, {
      attacker: combatant,
      kind,
      criticalMotion: weapon.criticalMotion
    });
    this.emit('criticalStart', combatant, { kind });
    this.say('致命の一撃');
    if (approach) this.riposteState.beginCritical(combatant, target, approach);
    return true;
  }
  startRoll(...args) {
    return this.witchMode ? this.witchMode.startRoll.apply(this, args) : this.startRollDefault(...args);
  }
  startRollDefault(combatant, rollDirection) {
    if (this.staminaState.blocked(combatant, 'startRoll')) return false;
    const weightClass = rollClass(combatant.load);
    if (!weightClass) {
      if (combatant.player) {
        this.emit('actionRejected', combatant, {
          reason: '重量過多：回避不可',
          state: combatant.state
        });
      }
      return false;
    }
    if (!this.available(combatant) || !this.spend(combatant, 20)) {
      return false;
    }
    const ninja = combatant.ring === 'ninja' && weightClass === 'light';
    const rollParameters = ROLLS[weightClass];
    const length = Math.hypot(rollDirection.x, rollDirection.z);
    const backstep = length < 0.15;
    const facingDirection = forward(combatant.angle);
    rollDirection = backstep ? {
      x: -facingDirection.x,
      z: -facingDirection.z
    } : {
      x: rollDirection.x / length,
      z: rollDirection.z / length
    };
    if (combatant.player && this.lock && !backstep) {
      const relativeDirection = Math.atan2(rollDirection.x, rollDirection.z) - combatant.angle;
      rollDirection = forward(combatant.angle + Math.round(relativeDirection / (Math.PI / 2)) * (Math.PI / 2));
    }
    this.setState(combatant, backstep ? 'backstep' : 'roll', backstep ? 0.63 : rollParameters.duration, {
      dir: rollDirection,
      rc: weightClass,
      ninja,
      distance: backstep ? 1.25 : ninja ? 4 : rollParameters.distance,
      invincible: backstep ? 0 : ninja ? 13 / 30 : rollParameters.invincible
    });
    this.emit('roll', combatant, { weight: weightClass });
    this.staminaState.observe();
    return true;
  }
  kick(combatant) {
    if (this.staminaState.blocked(combatant, 'kick')) return false;
    if (combatant.weapon === 'curved') {
      this.startAttack(combatant, 'retreat');
      return;
    }
    if (!this.available(combatant) || !this.spend(combatant, 20)) {
      return;
    }
    this.setState(combatant, 'kick', 0.83, { hit: false });
    this.staminaState.observe();
    this.emit('cloth', combatant);
  }
  heal(combatant) {
    if (this.staminaState.blocked(combatant, 'heal')) return false;
    if (!this.available(combatant)) {
      return;
    }
    if (combatant.player && !this.flasks) {
      this.emit('actionRejected', combatant, {
        reason: 'エスト残数なし',
        state: combatant.state
      });
      return;
    }
    if (combatant.player) {
      this.flasks--;
    }
    this.setState(combatant, 'heal', 1.05, { healed: false });
    this.emit('drink', combatant);
  }
  controls(input, deltaTime, cameraYaw) {
    const comboInput = this.comboState.prepareInput(input, deltaTime);
    return this.witchMode ? this.witchMode.controls.call(this, comboInput, deltaTime, cameraYaw) :
      this.controlsDefault(comboInput, deltaTime, cameraYaw);
  }
  controlsDefault(input, deltaTime, cameraYaw) {
    if (this.finished) {
      return;
    }
    this.riposteState.refreshBuffer();
    input = this.staminaState.prepareControls(input);
    const combatant = this.player;
    const position = { x: combatant.x, z: combatant.z };
    const pressed = input.pressed || {};
    const held = input.held || {};
    const released = input.released || {};
    if (pressed.weaponNext && combatant.hp > 0) {
      this.pendingWeaponSwitches++;
    }
    if (pressed.shieldNext && combatant.hp > 0) {
      this.pendingShieldSwitches++;
    }
    if (pressed.armorNext && combatant.hp > 0) {
      this.pendingArmorSwitches++;
    }
    if (this.pendingArmorSwitches && this.available(combatant)) {
      const armors = Object.keys(ARMOR_SETS);
      this.equip(combatant, { armorSet: armors[(armors.indexOf(combatant.armorSet) + this.pendingArmorSwitches) % armors.length] });
      this.pendingArmorSwitches = 0;
      this.say(ARMOR_SETS[combatant.armorSet].label);
      this.emit('armorChanged', combatant, { armorSet: combatant.armorSet });
    }
    if (this.pendingShieldSwitches && this.available(combatant)) {
      const shields = Object.keys(SHIELDS);
      this.equip(combatant, { shield: shields[(shields.indexOf(combatant.shield) + this.pendingShieldSwitches) % shields.length] });
      this.pendingShieldSwitches = 0;
      this.say(SHIELDS[combatant.shield].label);
      this.emit('shieldChanged', combatant, { shield: combatant.shield });
    }
    if (this.pendingWeaponSwitches && this.available(combatant)) {
      const weapons = Object.keys(WEAPONS);
      this.equip(combatant, { weapon: weapons[(weapons.indexOf(combatant.weapon) + this.pendingWeaponSwitches) % weapons.length] });
      this.pendingWeaponSwitches = 0;
      combatant.combo = 0;
      combatant.comboUntil = 0;
      this.say(WEAPONS[combatant.weapon].label);
      this.emit('weaponChanged', combatant, { weapon: combatant.weapon });
    }
    if (pressed.lock) {
      this.toggleLock();
    }
    if (this.lock && (this.lock.hp <= 0 || distance(combatant, this.lock) > 20 || !this.lineOfSight(combatant, this.lock))) {
      this.lock = null;
      this.emit('lockReleased', combatant, { reason: '距離・視線・対象消滅' });
    }
    if (this.lock && Math.abs(input.camera?.x || 0) > 0.7 && this.clock > (this.switchAt || 0)) {
      this.switchLock(Math.sign(input.camera.x));
      this.switchAt = this.clock + 0.35;
    }
    const currentMove = input.move || {
      x: 0,
      y: 0
    };
    const movement = (pressed.light || pressed.heavy) && Math.hypot(currentMove.x, currentMove.y) < 0.1 && input.actionMove ? input.actionMove : currentMove;
    const yaw = this.lock ? facing(combatant, this.lock) : cameraYaw;
    const f = forward(yaw);
    const right = {
      x: -f.z,
      z: f.x
    };
    const dir = {
      x: f.x * -movement.y + right.x * movement.x,
      z: f.z * -movement.y + right.z * movement.x
    };
    if (movement.y < -0.75 && (this.previousY || 0) > -0.3) {
      this.forwardTap = this.clock;
    }
    this.previousY = movement.y;
    if (pressed.dodge) {
      this.dodgeDir = null;
    }
    if (held.dodge) {
      this.dodgeHold += deltaTime;
      if (Math.hypot(dir.x, dir.z) > 0.15) {
        this.dodgeDir = { ...dir };
        this.dodgeDirAt = this.clock;
      }
    }
    if (released.dodge) {
      let dodgeDir = dir;
      if (Math.hypot(dir.x, dir.z) < 0.15) {
        if (input.dodgeMove) {
          const dm = input.dodgeMove;
          dodgeDir = {
            x: f.x * -dm.y + right.x * dm.x,
            z: f.z * -dm.y + right.z * dm.x
          };
        } else if (this.dodgeDir && this.clock - this.dodgeDirAt < 0.1) {
          dodgeDir = this.dodgeDir;
        }
      }
      if (this.dodgeHold < 0.3 || combatant.speed < 1) {
        this.queue('dodge', dodgeDir);
      }
      this.dodgeHold = 0;
      this.dodgeDir = null;
    }
    const sprint = held.dodge && this.dodgeHold > 0.3 && Math.hypot(movement.x, movement.y) > 0.2 && combatant.stamina > 0 && combatant.load <= 100;
    if (WEAPONS[combatant.weapon].inputMapping === 'legacy') {
      if (pressed.light) {
        this.queue(this.clock - (this.forwardTap ?? -99) < 0.15 ? 'kick' : sprint ? 'running' : 'light', dir);
      }
      if (pressed.heavy) {
        this.queue(this.clock - (this.forwardTap ?? -99) < 0.15 ? 'jump' : 'heavy', dir);
      }
    } else {
      const mapping = WEAPONS[combatant.weapon].inputMapping;
      for (const button of ['light', 'heavy']) {
        if (pressed[button]) {
          if (mapping[button + 'Hold']) {
            this.attackHolds[button] = {
              elapsed: 0,
              dir: { ...dir },
              weapon: combatant.weapon,
              twoHand: combatant.twoHand
            };
          } else {
            this.queue(button, dir);
          }
        }
        const hold = this.attackHolds[button];
        if (!hold) {
          continue;
        }
        if (hold.weapon !== combatant.weapon || hold.twoHand !== combatant.twoHand || combatant.hp <= 0) {
          delete this.attackHolds[button];
          continue;
        }
        if (held[button]) {
          hold.elapsed += deltaTime;
        }
        if (hold.elapsed >= ATTACK_HOLD_SECONDS) {
          this.queue(button + 'Hold', hold.dir);
          delete this.attackHolds[button];
        } else if (released[button]) {
          this.queue(button, hold.dir);
          delete this.attackHolds[button];
        } else if (!held[button]) {
          delete this.attackHolds[button];
        }
      }
    }
    if (pressed.parry) {
      this.queue('parry', dir);
    }
    if (pressed.stance) {
      this.queue('stance', dir);
    }
    if (pressed.heal) {
      this.queue('heal', dir);
    }
    if (this.available(combatant)) {
      combatant.guard = !!held.guard && (combatant.hasShield || combatant.twoHand);
    }
    if (this.buffer && this.clock - this.buffer.at > 0.38) {
      this.emit('inputExpired', combatant, {
        action: this.buffer.action,
        state: combatant.state
      });
      this.buffer = null;
    }
    if (this.available(combatant) && this.buffer) {
      const {
        action,
        dir: storedDir
      } = this.buffer;
      this.buffer = null;
      if (action === 'dodge') {
        this.startRoll(combatant, storedDir);
      } else if (action === 'parry') {
        if (combatant.twoHand) {
          this.startAttack(combatant, 'heavy');
        } else if (!combatant.hasShield && !combatant.witchPlayer) {
          this.emit('actionRejected', combatant, { reason: '盾がないためパリィできません' });
        } else if (!combatant.witchPlayer && SHIELDS[combatant.shield].noParry) {
          this.kick(combatant);
        } else {
          this.startParry(combatant);
        }
      } else if (action === 'stance') {
        this.setState(combatant, 'stance', 0.42);
        combatant.twoHand = !combatant.twoHand;
        this.emit('cloth', combatant);
      } else if (action === 'heal') {
        this.heal(combatant);
      } else if (action === 'kick') {
        this.kick(combatant);
      } else {
        if (Math.hypot(dir.x, dir.z) > 0.2 && !this.lock) {
          combatant.angle = Math.atan2(dir.x, dir.z);
        }
        this.startAttack(combatant, action);
      }
    }
    if (this.available(combatant)) {
      combatant.guard = !!held.guard && (combatant.hasShield || combatant.twoHand);
      combatant.state = combatant.guard ? 'guard' : 'idle';
      if (this.lock) {
        combatant.angle += clamp(angleDelta(combatant.angle, facing(combatant, this.lock)), -deltaTime * 9, deltaTime * 9);
      }
      const len = Math.hypot(dir.x, dir.z);
      const speed = (combatant.load > 100 ? 1.1 : combatant.guard ? 1.5 : sprint ? 5.2 : 2.65) * Math.min(1, len);
      if (len > 0.08) {
        if (!this.lock) {
          combatant.angle += clamp(angleDelta(combatant.angle, Math.atan2(dir.x, dir.z)), -deltaTime * 9, deltaTime * 9);
        }
        combatant.x += dir.x / (len || 1) * speed * deltaTime;
        combatant.z += dir.z / (len || 1) * speed * deltaTime;
        if (sprint) {
          combatant.stamina = Math.max(0, combatant.stamina - 16 * deltaTime);
          combatant.regenDelay = PLAYER.regenDelay;
          this.staminaState.recovering = false;
        }
      }
      combatant.speed = speed;
      const locomotion = speed > 0.1 ? sprint ? 'sprint' : combatant.guard ? 'guardWalk' : this.lock ? 'strafe' : 'walk' : combatant.guard ? 'guard' : 'idle';
      if (locomotion !== this.locomotion) {
        this.locomotion = locomotion;
        if (locomotion !== 'idle') {
          this.emit('locomotion', combatant, { motion: locomotion });
        }
      }
    } else {
      combatant.speed = 0;
    }
    this.staminaState.observe();
    if (this.staminaState.isStunned() && combatant.state !== 'critical') Object.assign(combatant, position);
  }
  queue(action, dir) {
    const riposteTarget = this.riposteState.queueTarget(action);
    if (riposteTarget) action = 'light';
    this.staminaState.observe();
    if (this.staminaState.isStunned() && action !== 'parry' && !(action === 'light' && this.staminaState.riposteOpening())) {
      this.staminaState.blocked(this.player, action);
      return false;
    }
    if (this.buffer) {
      this.emit('inputReplaced', this.player, {
        action: this.buffer.action,
        replacement: action
      });
    }
    this.buffer = {
      action,
      dir: { ...dir },
      at: this.clock
    };
    if (riposteTarget) this.buffer.riposteTarget = riposteTarget.id;
    this.emit('inputQueued', this.player, {
      action,
      state: this.player.state
    });
  }
  ai(combatant, deltaTime) {
    if (this.riposteState.active?.yielding.has(combatant)) return;
    if (this.finished) {
      combatant.speed = 0;
      return;
    }
    if (KNIGHT_ENEMIES[combatant.type] && this.enemyDrill?.mode === 'repeat') {
      knightAI(this, combatant, deltaTime);
      return;
    }
    if (combatant.type === 'blackKnight' && this.knightDrill) {
      const drill = this.knightDrill;
      combatant.speed = 0;
      if (drill.mode === 'preview') {
        return;
      }
      if (drill.mode === 'repeat' && this.available(combatant)) {
        combatant.brain -= deltaTime;
        if (combatant.brain <= 0) {
          combatant.x = 0;
          combatant.z = 0;
          combatant.y = this.ground(0, 0);
          combatant.angle = 0;
          this.startBlackKnightAttack(combatant, drill.attack);
          combatant.brain = 1.1;
        }
        return;
      }
    }
    if (this.aiFrozen) {
      if (this.available(combatant)) {
        combatant.guard = this.testShield;
        combatant.state = combatant.guard ? 'guard' : 'idle';
      }
      combatant.speed = 0;
      return;
    }
    if (this.testDrill) {
      if (!this.available(combatant)) {
        return;
      }
      combatant.speed = 0;
      combatant.brain -= deltaTime;
      combatant.angle = facing(combatant, this.player);
      if (combatant.brain <= 0) {
        this.startAttack(combatant, 'light');
        combatant.brain = 2.3;
      }
      return;
    }
    if (!this.available(combatant)) {
      return;
    }
    const target = this.attackTarget(combatant);
    if (!target) {
      combatant.speed = 0;
      return;
    }
    if (combatant.type === 'blackKnight') {
      this.blackKnightAI(combatant, deltaTime, target);
      return;
    }
    if (KNIGHT_ENEMIES[combatant.type]) {
      knightAI(this, combatant, deltaTime, target);
      return;
    }
    if (combatant.type === 'hollowCrossbow' && combatant.ranged) {
      const playerDistance = distance(combatant, target);
      const turn = angleDelta(combatant.angle, facing(combatant, target));
      combatant.angle += clamp(turn, -deltaTime * 2.5, deltaTime * 2.5);
      combatant.brain -= deltaTime;
      combatant.guard = false;
      combatant.speed = 0;
      if (playerDistance < 3.7) {
        this.startKnightAttack(combatant, 'switchMelee');
        combatant.brain = 0.5;
      } else if (playerDistance <= 18 && combatant.brain <= 0 && Math.abs(turn) < 0.18) {
        this.startKnightAttack(combatant, 'shot');
        combatant.brain = 1.5;
      }
      return;
    }
    const playerDistance = distance(combatant, target);
    const turn = angleDelta(combatant.angle, facing(combatant, target));
    combatant.angle += clamp(turn, -deltaTime * 2.5, deltaTime * 2.5);
    combatant.brain -= deltaTime;
    combatant.guard = false;
    combatant.speed = 0;
    if (playerDistance > 12) {
      return;
    }
    if (combatant.hp < combatant.maxHp * 0.4 && !combatant.healingUsed && playerDistance > 3.2) {
      combatant.healingUsed = true;
      this.heal(combatant);
      return;
    }
    const range = WEAPONS[combatant.weapon].range;
    if (playerDistance > range * 0.87) {
      const direction = forward(combatant.angle);
      combatant.speed = playerDistance > 6 ? 1.8 : 1.15;
      combatant.x += direction.x * combatant.speed * deltaTime;
      combatant.z += direction.z * combatant.speed * deltaTime;
      combatant.guard = combatant.hasShield && playerDistance < 4 && Math.sin(this.clock * 0.9 + combatant.id) > 0.05;
    } else if (combatant.brain <= 0 && Math.abs(turn) < 0.5) {
      this.startAttack(combatant, Math.sin(this.clock + combatant.id) > 0.6 ? 'heavy' : 'light');
      combatant.brain = 1.1 + combatant.id % 3 * 0.25;
      return;
    } else {
      combatant.guard = combatant.hasShield && combatant.stamina > 15 && Math.sin(this.clock * 1.5 + combatant.id) > 0;
    }
    if (combatant.guard) {
      combatant.state = 'guard';
    } else {
      combatant.state = 'idle';
    }
  }
  blackKnightAI(combatant, deltaTime, target = this.player) {
    const playerDistance = distance(combatant, target);
    const turn = angleDelta(combatant.angle, facing(combatant, target));
    combatant.angle += clamp(turn, -deltaTime * 1.9, deltaTime * 1.9);
    combatant.brain -= deltaTime;
    combatant.speed = 0;
    combatant.guard = false;
    if (playerDistance > 14) {
      return;
    }
    if (combatant.brain <= 0 && Math.abs(turn) < 0.42) {
      let id;
      if (playerDistance > 3.4 && playerDistance < 8.2) {
        id = 'running';
      } else if (playerDistance < 2.85) {
        const pool = playerDistance < 1.65 && target.guard ? ['bash', 'combo', 'golf'] : ['combo', 'pound', 'golf', 'stab', 'charged'];
        id = pool[(combatant.attackCycle || 0) % pool.length];
        combatant.attackCycle = (combatant.attackCycle || 0) + 1;
      }
      if (id) {
        this.startBlackKnightAttack(combatant, id);
        combatant.brain = 0.85;
        return;
      }
    }
    if (playerDistance > 1.9) {
      const direction = forward(combatant.angle);
      combatant.speed = playerDistance > 6 ? 2.1 : 1.15;
      combatant.x += direction.x * combatant.speed * deltaTime;
      combatant.z += direction.z * combatant.speed * deltaTime;
    }
    combatant.guard = combatant.stamina > 20 && playerDistance < 4 && Math.sin(this.clock * 0.8) > 0.15;
    combatant.state = combatant.guard ? 'guard' : 'idle';
  }
  invulnerable(...args) {
    return this.witchMode ? this.witchMode.invulnerable.apply(this, args) : this.invulnerableDefault(...args);
  }
  invulnerableDefault(combatant, parryAttacker) {
    return this.comboState.protects(combatant, parryAttacker) || this.rangedParryState.protects(combatant, parryAttacker) ||
      ['critical', 'victim', 'dead'].includes(combatant.state) || combatant.state === 'roll' && combatant.time < combatant.data.invincible ||
      combatant.player && this.enemies.some(e => e.hp > 0 && e.state === 'parried' && e.time < e.duration && e.data.parriedBy === combatant.id);
  }
  hit(...args) {
    return this.witchMode ? this.witchMode.hit.apply(this, args) : this.hitDefault(...args);
  }
  modifyDirectDamage(_attacker, _target, amount) {
    return amount;
  }
  hitDefault(attacker, target, data, critical = false) {
    if (this.rangedParryState.parry(attacker, target, data, critical)) {
      this.comboState.onRangedParry(attacker);
      if (this.comboState.session) this.say('パリィ成功 — 外縁が消えたら順番に入力');
      return true;
    }
    this.staminaState.observe();
    const parryData = target.data;
    const result = this.resolveHit(attacker, target, data, critical);
    this.staminaState.parried(attacker, target, parryData);
    this.staminaState.observe();
    return result;
  }
  resolveHit(attacker, target, data, critical = false) {
    if (this.finished || target.hp <= 0) {
      return false;
    }
    const parryOpen = !critical && target.state === 'parry' && target.time >= PARRY.start &&
      target.time < PARRY.end && !data.unparryable;
    if (this.invulnerable(target, target.player && parryOpen ? attacker : null)) {
      if (target.player && target.state === 'roll' && !target.data.evaded) {
        target.data.evaded = true;
        this.emit('motionConfirmed', target, {
          motion: 'roll',
          result: '回避成功 / 無敵判定'
        });
      }
      return false;
    }
    const isFrontal = isFrontalAttack(target, attacker);
    if (!critical && target.type === 'balderRapier' && target.state === 'attack' && target.data.parryStance && target.time >= target.data.parryOpen && target.time < target.data.parryClose && isFrontal && !data.unparryable) {
      this.setState(attacker, 'parried', 1.7, {
        parriedBy: target.id,
        counterAttacker: target
      });
      this.setState(target, 'idle');
      this.startKnightAttack(target, 'riposte');
      this.emit('parry', target);
      this.hitstop = 0.065;
      this.say('敵のパリィ — リポスト反撃');
      return true;
    }
    if (parryOpen && (target.player || isFrontal)) {
      this.setState(attacker, 'parried', attacker.canRiposte === false ? 1.2 : 2.6, { parriedBy: target.id });
      this.emit('parry', target);
      this.emit('motionConfirmed', target, {
        motion: 'parry',
        result: 'パリィ成功'
      });
      this.hitstop = 0.065;
      this.say(this.comboState.session?.target === attacker ? 'パリィ成功 — 外縁が消えたら順番に入力' :
        attacker.canRiposte === false ? 'パリィ成功 — 隙に通常攻撃' : 'パリィ成功  —  RBで致命');
      return true;
    }
    const power = incomingAttackPower(attacker, data.ar, critical);
    if (!critical && target.guard && isFrontal && !data.unguardable) {
      const shield = target.twoHand ? {
        cut: 0.65,
        stability: 30
      } : SHIELDS[target.shield];
      target.stamina = Math.max(target.player ? 0 : -50, target.stamina - data.staminaDamage * (1 - shield.stability / 100));
      target.regenDelay = target.player ? PLAYER.regenDelay : 0.65;
      if (target.player) this.staminaState.recovering = false;
      const chipDamage = Math.max(0, Math.round(power * (1 - shield.cut)));
      this.battleDamage.record(attacker, target, chipDamage, data.damageReportSource ?? 'ガード削り');
      target.hp = Math.max(0, target.hp - chipDamage);
      const knockbackDirection = forward(attacker.angle);
      const slide = 0.35 * (1 - shield.stability / 100);
      target.x += knockbackDirection.x * slide;
      target.z += knockbackDirection.z * slide;
      if (data.guardKnockback) {
        target.x += knockbackDirection.x * data.guardKnockback;
        target.z += knockbackDirection.z * data.guardKnockback;
      }
      if (target.stamina <= 0) {
        this.setState(target, 'guardbreak', 36 / 30);
        this.emit('guardbreak', target);
        this.say('ガードブレイク');
      } else {
        target.blockRecoil = 0.25;
        this.emit('block', target, { chip: chipDamage });
        if (target.player) {
          this.emit('motionConfirmed', target, {
            motion: 'guard',
            result: 'ガード成功'
          });
        }
        if (!data.continuous && !attacker.twoHand && WEAPONS[attacker.weapon].category !== 'greatsword') {
          this.setState(attacker, 'recoil', 0.45);
        }
      }
      this.hitstop = 0.04;
      if (target.hp <= 0) {
        this.kill(target);
      }
      return true;
    }
    let amount = power;
    if (target.state === 'guardbreak' || target.state === 'parried' && target.canRiposte === false || target.state === 'roll' && target.time >= target.data.invincible) {
      amount *= 1.4;
    }
    if (attacker.buff === 'fire') {
      amount += PLAYER_BALANCE.elementalBonus;
    }
    if (attacker.buff === 'lightning' || attacker.buff === 'magic') {
      amount += PLAYER_BALANCE.elementalBonus;
    }
    const combo = critical && this.isComboExecution(attacker, target) ? this.comboState.session : null;
    const bonuses = [];
    amount = this.modifyDirectDamage(attacker, target, positiveDamage(amount), bonuses);
    const source = data.damageReportSource ?? (attacker.faction === 'player' && !attacker.player ? '召喚・味方の攻撃' :
      combo ? (combo.finalCritical ? 'コンボ致命' : 'コンボ基本攻撃') : critical ? '致命攻撃' :
        data.kind === 'magic' ? '魔法攻撃' : '通常攻撃');
    this.battleDamage.record(attacker, target, amount, source, bonuses);
    target.hp = Math.max(0, target.hp - amount);
    target.poise -= data.poise;
    target.poiseTimer = 4;
    const stagger = target.poise <= 0;
    if (target.player && !stagger) {
      this.emit('motionConfirmed', target, {
        motion: 'poise',
        result: '強靭維持成功 / 動作継続'
      });
    }
    if (stagger && !critical) {
      this.setState(target, 'stagger', data.knockup ? 0.95 : data.kind === 'jump' ? 0.95 : 0.55);
      target.poise = target.maxPoise;
    }
    if (!critical && data.knockback) {
      const knockbackDirection = forward(attacker.angle);
      target.x += knockbackDirection.x * data.knockback;
      target.z += knockbackDirection.z * data.knockback;
    }
    if (!critical && data.knockup) {
      target.vy = data.knockup;
    }
    target.bleed += data.bleed || 0;
    if (target.bleed >= 100) {
      target.bleed = 0;
      const damage = Math.round(target.maxHp * 0.3);
      this.battleDamage.record(attacker, target, damage, '出血');
      target.hp = Math.max(0, target.hp - damage);
      this.emit('bleed', target);
    }
    if (attacker.statusAttack) {
      const key = attacker.statusAttack;
      if (key === 'bleed') {
        target.bleed += 42;
      } else {
        target[key + 'Build'] = (target[key + 'Build'] || 0) + 42;
      }
    }
    if (attacker.type === 'torch') this.emit('element', target, { element: 'fire', sourceType: attacker.type, visualOnly: true });
    if (attacker.buff && attacker.buff !== 'none') {
      this.emit('element', target, { element: attacker.buff, sourceType: attacker.type, visualOnly: !attacker.player });
    }
    this.emit('hit', target, {
      damage: amount,
      critical,
      stagger,
      from: attacker.id,
      weapon: attacker.weapon,
      actorType: attacker.type,
      projectile: data.projectile,
      motion: data.motion,
      impactAngle: attacker.angle,
      damageType: data.damageType || 'normal',
      ...(combo && this.comboState.primaryHit(target, amount))
    });
    if (attacker.player) {
      this.emit('motionConfirmed', attacker, {
        motion: attacker.state === 'critical' ? attacker.data.kind : data.kind || 'light',
        result: critical ? '致命命中成功' : '命中成功'
      });
    }
    this.hitstop = critical ? 0.067 : 0.035;
    if (target.hp <= 0) {
      this.kill(target, attacker.player && critical && attacker.state === 'critical' && attacker.data.kind === 'riposte');
    }
    if (combo) this.comboState.splashHit(combo, amount, data.damageType || 'normal');
    return true;
  }
  kill(combatant, relock = false, { damageOverTime = false } = {}) {
    if (combatant.state === 'dead') {
      return;
    }
    const combo = this.comboState.session;
    if (combatant === combo?.target && combatant.hp <= 0 && combo.player.hp > 0) this.comboState.grantRecovery(combo.player);
    this.setState(combatant, 'dead', 1.2);
    this.emit('death', combatant);
    if (combatant.player) {
      this.finished = true;
      this.outcome = 'defeat';
      this.emit('defeat', combatant);
    } else if (combatant.faction !== 'player') {
      const reward = combatant.soulReward ?? ENEMIES[combatant.type].souls;
      this.souls += reward;
      this.progression?.earn(reward);
      this.kills++;
      if (this.lock === combatant) {
        this.lock = relock ? this.nearestLockTarget() : null;
        if (this.lock) {
          this.emit('lock', this.lock);
        }
      }
      if (this.live().length === 0 && !this.finished) {
        if (this.waveMode && !this.bossMode) {
          const report = this.battleDamage.clearWave();
          if (report) this.emit('waveCleared', this.player, {
            wave: this.wave, difficulty: this.waveDifficulty, stage: this.waveStage, report
          });
        }
        if (this.waveMode && this.wave < WAVE_COUNTS.length) {
          this.wavePending = true;
        } else {
          this.finished = true;
          this.outcome = 'victory';
          this.emit('victory');
        }
      }
    }
    if (combo && this.comboState.session === combo) {
      if (combatant === combo.target) this.comboState.finish('targetDied', { damageOverTime });
      else if (combatant === combo.player) this.comboState.finish('interrupted');
    }
  }
  updateActor(combatant, deltaTime) {
    this.riposteState.beforeActorUpdate(combatant, deltaTime);
    this.staminaState.beforeActorUpdate(combatant, deltaTime);
    advanceActorStatus(this, combatant, deltaTime);
    if (!this.comboState.updateStrike(combatant, deltaTime)) advanceActorAction(this, combatant, deltaTime);
    if (advanceGroundedActor(combatant, this, deltaTime)) {
      this.emit('groundContact', combatant, { weight: 'medium' });
    }
    this.staminaState.afterActorUpdate(combatant);
    this.riposteState.afterActorUpdate(combatant);
    this.comboState.afterActorUpdate(combatant);
  }
  isComboExecution(combatant, target) {
    return this.comboState.ownsExecution(combatant, target);
  }
  ground(x, z) {
    return 0;
  }
  step(...args) {
    return this.witchMode ? this.witchMode.step.apply(this, args) : this.stepDefault(...args);
  }
  stepDefault(deltaTime, ...args) {
    if (this.equipmentFault || this.equipmentPaused) return false;
    if (this.knightDrill?.mode === 'preview' || this.enemyDrill?.mode === 'preview') return true;
    const stamina = this.staminaState;
    stamina.advance(deltaTime);
    stamina.insideStep = true;
    stamina.playerUpdated = false;
    try {
      const result = this.simulateStep(deltaTime, ...args);
      if (!stamina.playerUpdated) stamina.recover(this.player, stamina.recoveryTime);
      stamina.observe();
      this.riposteState.afterStep(result, deltaTime);
      return result;
    } finally {
      stamina.insideStep = false;
    }
  }
  simulateStep(deltaTime, input = {
    move: {
      x: 0,
      y: 0
    },
    held: {},
    pressed: {},
    released: {}
  }, cameraYaw = Math.PI) {
    if (this.equipmentFault || this.equipmentPaused) {
      return false;
    }
    try {
      for (const combatant of [
          this.player,
          ...this.enemies
        ]) {
        if (combatant.state === 'attack') {
          validateExecution(combatant, { phase: 'tick' });
        }
      }
    } catch (error) {
      this.stopForEquipmentError(error);
      throw error;
    }
    if (this.knightDrill?.mode === 'preview' || this.enemyDrill?.mode === 'preview') {
      return true;
    }
    if (this.hitstop > 0) {
      this.hitstop -= deltaTime;
      return false;
    }
    this.clock += deltaTime;
    this.controls(input, deltaTime, cameraYaw);
    for (const combatant of this.enemies) {
      this.ai(combatant, deltaTime);
    }
    for (const combatant of [
        this.player,
        ...this.enemies
      ]) {
      this.updateActor(combatant, deltaTime);
    }
    updateProjectiles(this, deltaTime);
    const all = [
        ...(this.npcTeamBattle ? [] : [this.player]),
      ...this.enemies
    ].filter(combatant => combatant.hp > 0 && !['critical', 'victim'].includes(combatant.state));
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        separateActors(all[i], all[j]);
      }
    }
    if (this.wavePending && !this.finished && this.player.hp > 0) {
      this.spawnWave();
    }
    return true;
  }
}
