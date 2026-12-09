import { statusDamageScale } from '../data/combat-balance.js';
import { staminaRecoveryRate } from './stamina.js';
const WALK_PHASE_PER_DISTANCE = 3.7;
const BLEED_DECAY_PER_SECOND = 2.5;
const STATUS_BUILDUP_DECAY_PER_SECOND = 2;
const STATUS_BUILDUP_THRESHOLD = 100;
const STATUS_DURATION_SECONDS = 45;
const BLEED_MAX_HP_FRACTION = 0.3;
const STATUS_DAMAGE_PER_SECOND = {
  poison: 3,
  toxic: 9
};
const STATUS_DAMAGE_LABELS = { poison: '毒（継続）', toxic: '猛毒（継続）' };
const STAMINA_RECOVERY_STATES = new Set(['idle', 'guard', 'stagger', 'parried']);

function advanceAnimationClock(combatant, deltaTime) {
  combatant.time += deltaTime;
  combatant.walkPhase += combatant.speed * deltaTime * WALK_PHASE_PER_DISTANCE;
  combatant.blockRecoil = Math.max(0, (combatant.blockRecoil || 0) - deltaTime);
}

function recoverPoise(combatant, deltaTime) {
  combatant.poiseTimer -= deltaTime;
  if (combatant.poiseTimer <= 0) {
    combatant.poise = combatant.maxPoise;
  }
}

function expireWeaponEffect(combatant, deltaTime) {
  combatant.buffTimer = Math.max(0, (combatant.buffTimer || 0) - deltaTime);
  if (combatant.buffTimer <= 0) {
    combatant.buff = 'none';
  }
}

function advanceDamageOverTime(world, combatant, deltaTime) {
  for (const [status, damagePerSecond] of Object.entries(STATUS_DAMAGE_PER_SECOND)) {
    const buildupField = `${ status }Build`;
    combatant[buildupField] = Math.max(0, (combatant[buildupField] || 0) - deltaTime * STATUS_BUILDUP_DECAY_PER_SECOND);
    if (combatant[buildupField] >= STATUS_BUILDUP_THRESHOLD) {
      combatant[buildupField] = 0;
      combatant[status] = STATUS_DURATION_SECONDS;
      world.emit('status', combatant, { status });
    }
    if (combatant[status] > 0 && combatant.hp > 0 && !world.finished) {
      combatant[status] = Math.max(0, combatant[status] - deltaTime);
      const damage = deltaTime * damagePerSecond * statusDamageScale(combatant.type, combatant.region, combatant.isFinalBoss);
      world.battleDamage?.record(null, combatant, damage, STATUS_DAMAGE_LABELS[status]);
      combatant.hp = Math.max(0, combatant.hp - damage);
      if (combatant.hp <= 0) {
        world.kill(combatant, false, { damageOverTime: true });
      }
    }
  }
}

function resolveCurse(world, combatant) {
  const isTriggered = combatant.curseBuild >= STATUS_BUILDUP_THRESHOLD && combatant.hp > 0 && !world.finished;
  if (!isTriggered) {
    return;
  }
  combatant.curseBuild = 0;
  world.battleDamage?.record(null, combatant, combatant.hp, '呪死');
  combatant.hp = 0;
  combatant.cursed = true;
  world.emit('curse', combatant);
  world.kill(combatant);
}

function resolveBleed(world, combatant) {
  const isTriggered = combatant.bleed >= STATUS_BUILDUP_THRESHOLD && !world.finished;
  if (!isTriggered) {
    return;
  }
  combatant.bleed = 0;
  const damage = combatant.maxHp * BLEED_MAX_HP_FRACTION;
  world.battleDamage?.record(null, combatant, damage, '出血');
  combatant.hp = Math.max(0, combatant.hp - damage);
  world.emit('bleed', combatant);
  if (combatant.hp <= 0) {
    world.kill(combatant);
  }
}

function recoverAvailableStamina(combatant, deltaTime) {
  if (combatant.hp > 0 && combatant.regenDelay <= 0 && STAMINA_RECOVERY_STATES.has(combatant.state)) {
    combatant.stamina = Math.min(combatant.maxStamina, combatant.stamina + staminaRecoveryRate(combatant) * deltaTime);
  }
}

export function advanceActorStatus(world, combatant, deltaTime) {
  advanceAnimationClock(combatant, deltaTime);
  recoverPoise(combatant, deltaTime);
  combatant.bleed = Math.max(0, combatant.bleed - deltaTime * BLEED_DECAY_PER_SECOND);
  combatant.regenDelay -= deltaTime;
  expireWeaponEffect(combatant, deltaTime);
  advanceDamageOverTime(world, combatant, deltaTime);
  resolveCurse(world, combatant);
  resolveBleed(world, combatant);
  recoverAvailableStamina(combatant, deltaTime);
}
