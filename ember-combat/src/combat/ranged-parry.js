import { PARRY } from '../data/combat.js';
import { MAX_STAGES, STAMINA_MULTIPLIER, INVULNERABILITY_SECONDS } from '../data/ranged-parry.js';

function isWitchRangedAttack(attacker, data) {
  return attacker?.isFinalBoss && data?.kind === 'magic' && data?.damageType === 'magic';
}

function rangedParryIsOpen(world, attacker, target, data, critical) {
  const witchRangedAttack = isWitchRangedAttack(attacker, data);
  return !critical && !world.finished && target === world.player && target?.player === true && target.hp > 0 &&
    attacker?.player === false && (Boolean(data?.projectile) || witchRangedAttack) &&
    target.state === 'parry' && target.time >= PARRY.start && target.time < PARRY.end;
}

function performRangedParry(world, state) {
  const player = world.player;
  world.staminaState?.observe();
  state.stages = Math.min(MAX_STAGES, state.stages + 1);
  player.maxStamina = state.baseMaxStamina * STAMINA_MULTIPLIER ** state.stages;
  player.stamina = player.maxStamina;
  world.staminaState?.observe();

  state.invulnerableUntil = world.clock + INVULNERABILITY_SECONDS;

  world.emit('parry', player, { ranged: true });
  world.emit('motionConfirmed', player, {
    motion: 'parry',
    result: '遠距離パリィ成功'
  });
  world.hitstop = Math.max(world.hitstop || 0, 0.065);
  world.say?.('遠距離パリィ成功');
  return true;
}

export class RangedParryState {
  constructor(world) {
    Object.defineProperty(this, 'world', { value: world });
    this.stages = 0;
    this.baseMaxStamina = world.player.maxStamina;
    this.invulnerableUntil = 0;
  }
  parry(attacker, target, data, critical) {
    return rangedParryIsOpen(this.world, attacker, target, data, critical) && performRangedParry(this.world, this);
  }
  protects(combatant, attacker) {
    const witchMelee = attacker?.isFinalBoss && attacker.data?.kind === 'magicMelee';
    return combatant === this.world.player && this.world.clock < this.invulnerableUntil && combatant.hp > 0 && !witchMelee;
  }
}
