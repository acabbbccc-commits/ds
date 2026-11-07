import {
  PARRY,
  SHIELDS
} from '../data/combat.js';
import {
  angleDelta,
  clamp,
  distance,
  facing,
  forward
} from '../core/math.js';
import { SIMULATION_STEP_SECONDS } from '../core/simulation.js';
import {
  attackFrame,
  attackRoot,
  attackAngle,
  attackSweep
} from './attack-motion.js';
import { separateActors } from './actor-spacing.js';
import { advanceGroundedActor } from './ground-motion.js';
const FORECAST_HORIZON_SECONDS = 0.9;
const FRONTAL_HALF_ANGLE = 1.23;
const CONTACT_RANGE_PADDING = 0.25;
const MAX_CONTACT_HEIGHT_DIFFERENCE = 0.85;
const CONTACT_HALF_ANGLES = {
  slash: 0.6,
  shieldBash: 0.65,
  thrust: 0.3
};
const CUE_BOUNDARY_TOLERANCE = 1e-8;

export function isFrontalAttack(target, attacker) {
  return Math.abs(angleDelta(target.angle, facing(target, attacker))) < FRONTAL_HALF_ANGLE;
}

export function attackTouches(attacker, target, time = attacker.time) {
  const contactWindow = attackFrame(attacker.data, time);
  if (contactWindow.projectile || contactWindow.parryStance || contactWindow.switchToMelee) {
    return false;
  }
  const outsideContactTime = time < contactWindow.windup || time >= contactWindow.windup + contactWindow.active;
  const outsideContactRange = distance(attacker, target) > contactWindow.range + CONTACT_RANGE_PADDING;
  const outsideContactHeight = Math.abs(attacker.y - target.y) > MAX_CONTACT_HEIGHT_DIFFERENCE;
  if (outsideContactTime || outsideContactRange || outsideContactHeight) {
    return false;
  }
  const bladeAngle = contactWindow.motion === 'slash' ? attackSweep(contactWindow, time) : 0;
  const targetAngle = angleDelta(attacker.angle, facing(attacker, target));
  const contactHalfAngle = CONTACT_HALF_ANGLES[contactWindow.motion] ?? CONTACT_HALF_ANGLES.thrust;
  return Math.abs(angleDelta(bladeAngle, targetAngle)) < contactHalfAngle;
}

function firstParryContact(world, enemy, receiver) {
  const attack = enemy.data;
  const forecastReceiver = { ...receiver };
  const forecastAttacker = { ...enemy };
  const forecastEnd = Math.min(attack.duration, enemy.time + FORECAST_HORIZON_SECONDS + SIMULATION_STEP_SECONDS);
  for (let contactTime = enemy.time + SIMULATION_STEP_SECONDS; contactTime < forecastEnd; contactTime += SIMULATION_STEP_SECONDS) {
    if (forecastReceiver.player) {
      advanceGroundedActor(forecastReceiver, world, SIMULATION_STEP_SECONDS);
    }
    const lockTarget = forecastAttacker.player ? world.lock?.id === receiver.id ? forecastReceiver : world.lock : null;
    forecastAttacker.angle = attackAngle(forecastAttacker, forecastReceiver, contactTime, SIMULATION_STEP_SECONDS, world.enemyDrill, lockTarget);
    const direction = forward(forecastAttacker.angle);
    const rootDisplacement = attackRoot(attack, contactTime) - attackRoot(attack, contactTime - SIMULATION_STEP_SECONDS);
    forecastAttacker.x += direction.x * rootDisplacement;
    forecastAttacker.z += direction.z * rootDisplacement;
    const contactWindow = attackFrame(attack, contactTime);
    if (!contactWindow.hit.has(forecastReceiver.id) && attackTouches(forecastAttacker, forecastReceiver, contactTime)) {
      const canParryContact = !contactWindow.unparryable && (forecastReceiver.player || isFrontalAttack(forecastReceiver, forecastAttacker));
      return canParryContact ? contactTime : null;
    }
    advanceGroundedActor(forecastAttacker, world, SIMULATION_STEP_SECONDS);
    if (!forecastReceiver.player) {
      advanceGroundedActor(forecastReceiver, world, SIMULATION_STEP_SECONDS);
    }
    separateActors(forecastReceiver, forecastAttacker);
  }
  return null;
}

function createParryCue(world, receiver, enemy, contactTime) {
  const receiverUpdateOffset = receiver.player ? 0 : SIMULATION_STEP_SECONDS;
  const elapsedAtContact = contactTime - receiverUpdateOffset;
  const inputOpens = Math.max(0, elapsedAtContact - PARRY.end + SIMULATION_STEP_SECONDS);
  const inputCloses = Math.max(0, elapsedAtContact - PARRY.start);
  const cueStart = Math.max(0, contactTime - FORECAST_HORIZON_SECONDS);
  const cueDuration = contactTime - cueStart;
  const phase = enemy.time < inputOpens - CUE_BOUNDARY_TOLERANCE ? 'wait' : enemy.time <= inputCloses + CUE_BOUNDARY_TOLERANCE ? 'ready' : 'danger';
  return {
    id: enemy.id,
    impact: contactTime,
    remaining: contactTime - enemy.time,
    progress: clamp((enemy.time - cueStart) / cueDuration, 0, 1),
    orangeStart: (inputOpens - cueStart) / cueDuration,
    orangeEnd: (inputCloses - cueStart) / cueDuration,
    phase,
    canInput: world.available(receiver)
  };
}

export function parryCueFor(world, receiver, enemies) {
  if (world.finished || receiver.hp <= 0 || !receiver.witchPlayer && (receiver.twoHand || !receiver.hasShield || SHIELDS[receiver.shield].noParry) || !receiver.player && receiver.stamina <= 0) {
    return null;
  }
  let imminentCue = null;
  for (const enemy of enemies) {
    if (enemy.hp <= 0 || enemy.state !== 'attack' || enemy.data.unparryable || world.invulnerable(receiver, enemy) ||
      !receiver.player && (!isFrontalAttack(receiver, enemy) || !world.lineOfSight(receiver, enemy))) {
      continue;
    }
    const contactTime = firstParryContact(world, enemy, receiver);
    if (contactTime === null) {
      continue;
    }
    const cue = createParryCue(world, receiver, enemy, contactTime);
    if (!imminentCue || cue.remaining < imminentCue.remaining) {
      imminentCue = cue;
    }
  }
  return imminentCue;
}

export function incomingParryCue(world) {
  return parryCueFor(world, world.player, world.enemies);
}
