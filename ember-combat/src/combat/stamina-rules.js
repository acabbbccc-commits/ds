import { WEAPONS } from '../data/weapons.js';
import { MOVES } from '../data/moves.js';
import { staminaRecoveryRate } from './stamina.js';

export const STUN_STAMINA_RATIO = 0.2;
export const STUN_DURATION_SECONDS = 3;
export const NAMED_WEAPON_IDS = new Set([
  'blackKnightSword', 'balderSideSword', 'rapier', 'heavyKnightMace',
  'heavyKnightGreatsword', 'silverKnightSword', 'silverKnightSpear'
]);

export function createAttackStaminaBudget(combatant, moveId, cost) {
  const named = NAMED_WEAPON_IDS.has(combatant.weapon) && Object.values(WEAPONS[combatant.weapon].inputMapping).includes(moveId);
  const halfPower = combatant.weapon === 'blackKnightSword' && moveId === WEAPONS.blackKnightSword.inputMapping.light;
  const total = cost * (named && !halfPower ? 2 : 1);
  return { total, perHit: total / (MOVES[moveId]?.sequence?.length || 1), halfPower };
}

export class StaminaState {
  constructor(world) {
    Object.defineProperty(this, 'world', { value: world });
    this.remaining = 0;
    this.armed = true;
    this.recovering = false;
    this.parryTarget = null;
    this.pendingRiposte = null;
    this.recoveryTime = 0;
    this.insideStep = false;
    this.playerUpdated = false;
  }
  isStunned(combatant = this.world.player) {
    return combatant === this.world.player && this.remaining > 0;
  }
  riposteOpening() {
    const target = this.parryTarget;
    return target && target.hp > 0 && target.canRiposte !== false && target.state === 'parried' && target.data.parriedBy === this.world.player.id && target.time < target.duration;
  }
  enforce() {
    const world = this.world;
    const player = world.player;
    if (!this.isStunned()) return;
    const riposte = player.state === 'critical' && player.data.kind === 'riposte' && player.data.target === this.parryTarget;
    const combo = (player.state === 'attack' && player.data.comboExecution || player.state === 'critical' && player.data.kind === 'riposte') &&
      world.isComboExecution(player, player.data.target);
    if (!combo && (['attack', 'guard', 'roll', 'backstep', 'kick', 'heal', 'stance'].includes(player.state) || player.state === 'critical' && !riposte)) {
      world.setState(player, 'idle');
    }
    player.guard = false;
    player.speed = 0;
    player.visualJump = 0;
    world.attackHolds = {};
    world.dodgeHold = 0;
    world.dodgeDir = null;
    world.pendingWeaponSwitches = world.pendingShieldSwitches = world.pendingArmorSwitches = 0;
    if (world.buffer && world.buffer.action !== 'parry' && !(world.buffer.action === 'light' && this.riposteOpening())) world.buffer = null;
    player.regenDelay = this.remaining;
  }
  observe() {
    const world = this.world;
    const player = world.player;
    player.stamina = Math.max(0, player.stamina);
    if (player.hp <= 0 || world.finished) {
      this.remaining = 0;
      this.recovering = false;
      this.parryTarget = null;
      this.pendingRiposte = null;
      if (!Number.isFinite(player.regenDelay)) player.regenDelay = 0;
    } else if (!this.isStunned()) {
      if (player.stamina > player.maxStamina * STUN_STAMINA_RATIO) {
        this.armed = true;
      } else if (this.armed) {
        this.remaining = STUN_DURATION_SECONDS;
        this.armed = false;
        this.recovering = false;
        this.parryTarget = null;
        world.buffer = null;
        world.emit('stunStarted', player, { duration: STUN_DURATION_SECONDS, threshold: player.maxStamina * STUN_STAMINA_RATIO });
      }
    }
    this.enforce();
    player.stunRemaining = this.remaining;
  }
  advance(deltaTime) {
    this.observe();
    this.recoveryTime = this.recovering ? deltaTime : 0;
    if (this.isStunned()) {
      const blocked = Math.min(deltaTime, this.remaining);
      this.remaining = Math.max(0, this.remaining - deltaTime);
      if (this.remaining < 1e-9) {
        this.remaining = 0;
        this.recovering = true;
        this.world.player.regenDelay = 0;
        this.recoveryTime = Math.max(0, deltaTime - blocked);
        this.world.emit('stunEnded', this.world.player);
      } else {
        this.world.player.regenDelay = this.remaining;
      }
    }
    this.world.player.stunRemaining = this.remaining;
  }
  recover(combatant, deltaTime) {
    if (combatant !== this.world.player || !this.recovering || this.isStunned() || combatant.hp <= 0) return;
    combatant.stamina = Math.min(combatant.maxStamina, combatant.stamina + staminaRecoveryRate(combatant) * deltaTime);
    combatant.regenDelay = 0;
  }
  blocked(combatant, action) {
    this.observe();
    if (!this.isStunned(combatant)) return false;
    this.world.emit('actionRejected', combatant, { reason: 'スタン中', action, state: combatant.state });
    return true;
  }
  allowsCritical(combatant, target, kind) {
    this.observe();
    return !this.isStunned(combatant) || kind === 'riposte' &&
      (this.world.isComboExecution(combatant, target) || target === this.parryTarget && this.riposteOpening());
  }
  beforeActorUpdate(combatant, deltaTime) {
    if (combatant !== this.world.player) return;
    if (!this.insideStep) this.advance(deltaTime);
    this.playerUpdated = true;
    this.enforce();
    const data = combatant.data;
    const budget = data.staminaBudget;
    if (combatant.state === 'attack' && budget) {
      while (budget.paid < data.windows.length && combatant.time + deltaTime >= data.windows[budget.paid].poseStart) {
        if (!this.world.spend(combatant, budget.perHit)) {
          data.duration = combatant.duration = data.windows[budget.paid].poseStart;
          data.windows = data.windows.slice(0, budget.paid);
          data.cost = budget.perHit * budget.paid;
          break;
        }
        budget.paid++;
        if (combatant.state !== 'attack') break;
      }
    }
    if (this.isStunned() || this.recovering) combatant.regenDelay = Infinity;
  }
  afterActorUpdate(combatant) {
    this.recover(combatant, this.recoveryTime);
    this.observe();
  }
  prepareControls(input) {
    this.observe();
    const world = this.world;
    const player = world.player;
    if (this.pendingRiposte && this.pendingRiposte !== player.data) this.pendingRiposte = null;
    const opening = this.riposteOpening();
    const parry = player.state === 'parry' && player.data.stunParry;
    if (input.pressed?.light && (opening || parry)) {
      if (opening) world.queue('light', { x: 0, z: 0 });
      else this.pendingRiposte = player.data;
      input = {
        ...input,
        pressed: { ...input.pressed, light: false },
        held: { ...input.held, light: false },
        released: { ...input.released, light: false }
      };
    }
    if (world.buffer?.action === 'light' && opening) world.buffer.at = world.clock;
    if (this.isStunned()) {
      this.enforce();
      return {
        ...input, move: { x: 0, y: 0 }, actionMove: undefined, dodgeMove: undefined,
        pressed: { parry: input.pressed?.parry, lock: input.pressed?.lock }, held: {}, released: {}
      };
    }
    return input;
  }
  parried(attacker, target, parryData) {
    if (target !== this.world.player || !parryData.stunParry || attacker.state !== 'parried' || attacker.data.parriedBy !== target.id) return;
    this.parryTarget = attacker;
    if (this.pendingRiposte === parryData) {
      this.pendingRiposte = null;
      if (this.riposteOpening()) this.world.queue('light', { x: 0, z: 0 });
    }
  }
}
