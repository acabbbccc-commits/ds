import { WEAPONS } from '../data/combat.js';
import { KNIGHT_ENEMIES } from '../data/knights.js';
import { CRITICAL_CONTACT_SECONDS } from '../data/critical.js';
import { weaponPoise } from '../data/weapon-upgrades.js';
import {
  angleDelta,
  clamp,
  distance,
  facing,
  forward
} from '../core/math.js';
import {
  attackFrame,
  attackRoot,
  attackAngle
} from './attack-motion.js';
import { attackTouches } from './parry-timing.js';
import {
  validateActorEquipment,
  validateExecution
} from './equipment-validation.js';
import { launchProjectile } from './knight-combat.js';
const DEATH_ANIMATION_SECONDS = 1.2;
const JUMP_VISUAL_HEIGHT = 0.65;
const ROLL_LANDING_PROGRESS = 0.48;
const KICK_CONTACT_SECONDS = 0.28;
const KICK_RANGE = 1.85;
const KICK_HALF_ANGLE = 0.65;
const KICK_GUARDBREAK_SECONDS = 1.2;
const KICK_STAGGER_SECONDS = 0.7;
const HEAL_CONTACT_SECONDS = 0.565;
const DEFAULT_ESTUS_HEAL = 60;
const PERSISTENT_ACTION_STATES = new Set(['idle', 'guard', 'dead']);

function advanceAttackRootMotion(world, combatant, actionData, elapsed, deltaTime) {
  validateExecution(combatant, { phase: 'contact' });
  const target = KNIGHT_ENEMIES[combatant.type] ? world.attackTarget(combatant) : null;
  combatant.angle = attackAngle(combatant, target, elapsed, deltaTime, world.enemyDrill, world.lock);
  const previousTime = Math.max(0, elapsed - deltaTime);
  const rootDistance = attackRoot(actionData, elapsed) - attackRoot(actionData, previousTime);
  const direction = forward(combatant.angle);
  combatant.x += direction.x * rootDistance;
  combatant.z += direction.z * rootDistance;
}

function advanceJumpArc(world, combatant, actionData, elapsed) {
  const contactEnd = actionData.windup + actionData.active;
  combatant.visualJump = actionData.kind === 'jump' ? Math.sin(clamp(elapsed / contactEnd, 0, 1) * Math.PI) * JUMP_VISUAL_HEIGHT : 0;
  if (actionData.kind === 'jump' && elapsed >= contactEnd && !actionData.landed) {
    actionData.landed = true;
    world.emit('groundContact', combatant, { weight: 'heavy' });
  }
}

function finishWeaponTransition(world, combatant, actionData, elapsed) {
  if (actionData.switchToMelee && elapsed >= actionData.windup && !actionData.switched) {
    actionData.switched = true;
    combatant.ranged = false;
    combatant.hasShield = combatant.rangedModel === 'greatbow';
    validateActorEquipment(combatant, { phase: 'switch' });
    world.emit('weaponChanged', combatant, { weapon: combatant.weapon });
  }
}

function releaseProjectile(world, combatant, actionData, elapsed) {
  if (actionData.projectile && elapsed >= actionData.windup && !actionData.fired) {
    actionData.fired = true;
    launchProjectile(world, combatant, actionData);
  }
}

function announceSwing(world, combatant, actionData, contactWindow, elapsed) {
  if (actionData.parryStance || actionData.switchToMelee) return;
  if (elapsed >= contactWindow.windup && !contactWindow.swung) {
    contactWindow.swung = true;
    world.emit('swing', combatant, {
      heavy: ['knight', 'blackKnight'].includes(actionData.kind)
        ? contactWindow.motion === 'overhead' || contactWindow.motion === 'underhand' || !!actionData.charged || /heavy|slam|charge|pound/i.test(actionData.attackId || '')
        : actionData.kind !== 'light',
      motion: contactWindow.motion,
      projectile: actionData.projectile,
      bossPattern: actionData.bossPattern
    });
    if (contactWindow.motion === 'overhead') {
      world.emit('groundContact', combatant, { weight: 'heavy' });
    }
  }
}

function resolveMeleeContacts(world, combatant, actionData, contactWindow, elapsed) {
  const isMeleeAttack = !actionData.projectile && !actionData.parryStance && !actionData.switchToMelee;
  const isContactActive = elapsed >= contactWindow.windup && elapsed < contactWindow.windup + contactWindow.active;
  if (!isMeleeAttack || !isContactActive) {
    return;
  }
  for (const target of world.attackTargets(combatant)) {
    if (contactWindow.hit.has(target.id)) {
      continue;
    }
    if (attackTouches(combatant, target, elapsed) && world.hit(combatant, target, contactWindow)) {
      contactWindow.hit.add(target.id);
    }
    if (combatant.state !== 'attack') {
      break;
    }
  }
}

function advanceAttack(world, combatant, actionData, elapsed, deltaTime) {
  advanceAttackRootMotion(world, combatant, actionData, elapsed, deltaTime);
  advanceJumpArc(world, combatant, actionData, elapsed);
  const contactWindow = attackFrame(actionData, elapsed);
  finishWeaponTransition(world, combatant, actionData, elapsed);
  releaseProjectile(world, combatant, actionData, elapsed);
  announceSwing(world, combatant, actionData, contactWindow, elapsed);
  resolveMeleeContacts(world, combatant, actionData, contactWindow, elapsed);
}

function rollDistanceProgress(progress) {
  return 1 - (1 - progress) ** 2.2;
}

function advanceDodge(world, combatant, actionData, elapsed, deltaTime) {
  const progress = clamp(elapsed / combatant.duration, 0, 1);
  const previousProgress = clamp((elapsed - deltaTime) / combatant.duration, 0, 1);
  const displacement = (rollDistanceProgress(progress) - rollDistanceProgress(previousProgress)) * actionData.distance;
  combatant.x += actionData.dir.x * displacement;
  combatant.z += actionData.dir.z * displacement;
  if (elapsed >= combatant.duration * ROLL_LANDING_PROGRESS && !actionData.landed) {
    actionData.landed = true;
    world.emit('groundContact', combatant, { weight: actionData.rc });
  }
}

function resolveKick(world, combatant, actionData, elapsed) {
  const canResolveContact = elapsed > KICK_CONTACT_SECONDS && !actionData.hit;
  if (!canResolveContact) {
    return;
  }
  actionData.hit = true;
  for (const target of world.attackTargets(combatant)) {
    const isInRange = distance(combatant, target) < KICK_RANGE;
    const isInFront = Math.abs(angleDelta(combatant.angle, facing(combatant, target))) < KICK_HALF_ANGLE;
    if (!isInRange || !isInFront) {
      continue;
    }
    if (target.guard) {
      target.stamina = target.player ? 0 : -10;
      world.setState(target, 'guardbreak', KICK_GUARDBREAK_SECONDS);
      world.emit('guardbreak', target);
      if (combatant.player) {
        world.emit('motionConfirmed', combatant, {
          motion: 'kick',
          result: 'キック／ガード崩し成功'
        });
      }
      world.say('ガードブレイク');
    } else {
      world.setState(target, 'stagger', KICK_STAGGER_SECONDS);
      world.emit('kickHit', target);
    }
  }
}

function resolveHealing(world, combatant, actionData, elapsed) {
  const canResolveHealing = elapsed > HEAL_CONTACT_SECONDS && !actionData.healed;
  if (!canResolveHealing) {
    return;
  }
  actionData.healed = true;
  combatant.hp = Math.min(combatant.maxHp, combatant.hp + (combatant.estusHeal || DEFAULT_ESTUS_HEAL));
  world.emit('heal', combatant);
  world.emit('motionConfirmed', combatant, {
    motion: 'heal',
    result: 'エスト回復成功'
  });
}

function criticalAttackData(world, combatant) {
  const gripMultiplier = combatant.twoHand ? 1.08 : 1;
  const criticalMultiplier = 2.5;
  const weaponCriticalRating = combatant.witchPlayer ? 100 : WEAPONS[combatant.weapon].critical;
  const ringMultiplier = combatant.ring === 'hornet' ? 1.3 : 1;
  const weaponLevel = combatant.player ? combatant.weaponLevels?.[combatant.weapon] || 1 : 1;
  return {
    ar: world.weaponAR(combatant) * gripMultiplier * criticalMultiplier * weaponCriticalRating / 100 * ringMultiplier,
    poise: combatant.witchPlayer ? 100 : weaponPoise(combatant.weapon, weaponLevel, 100),
    kind: 'critical',
    bleed: 0
  };
}

function resolveCritical(world, combatant, actionData, elapsed) {
  const canResolveCritical = elapsed > CRITICAL_CONTACT_SECONDS && !actionData.hit;
  if (!canResolveCritical) {
    return;
  }
  actionData.hit = true;
  const target = actionData.target;
  const originalState = target.state;
  target.state = 'stagger';
  world.hit(combatant, target, criticalAttackData(world, combatant), true);
  if (target.hp > 0) {
    target.state = originalState;
  }
}

function reportCompletedDeath(world, combatant, actionData, elapsed) {
  if (combatant.player && combatant.state === 'dead' && elapsed > DEATH_ANIMATION_SECONDS && !actionData.finished) {
    actionData.finished = true;
    world.emit('motionResult', combatant, {
      motion: 'dead',
      success: true,
      reason: '死亡モーション完了'
    });
  }
}
const ACTION_UPDATES = new Map([
  ['attack', advanceAttack],
  ['roll', advanceDodge],
  ['backstep', advanceDodge],
  ['kick', resolveKick],
  ['heal', resolveHealing],
  ['critical', resolveCritical]
]);

export function advanceActorAction(world, combatant, deltaTime) {
  const actionData = combatant.data;
  const elapsed = combatant.time;
  reportCompletedDeath(world, combatant, actionData, elapsed);
  ACTION_UPDATES.get(combatant.state)?.(world, combatant, actionData, elapsed, deltaTime);
  if (!PERSISTENT_ACTION_STATES.has(combatant.state) && combatant.time >= combatant.duration) {
    world.setState(combatant, 'idle');
    combatant.visualJump = 0;
  }
}
