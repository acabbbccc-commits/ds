import {
  smooth,
  clamp,
  angleDelta,
  facing
} from '../core/math.js';
import { KNIGHT_ENEMIES } from '../data/knights.js';
const PLAYER_TRACKING_WINDUP_RATIO = 0.65;
const PLAYER_TURN_SPEED = 1.7;
const KNIGHT_TRACKING_SECONDS = 0.24;
const KNIGHT_TRACKING_WINDUP_RATIO = 0.4;
const KNIGHT_TURN_SPEED = 0.8;
const LUNGE_LEAD_SECONDS = 0.09;
const LUNGE_DURATION_SECONDS = 0.25;

function turnTowardTarget(attacker, target, deltaTime, turnSpeed) {
  const maximumTurn = deltaTime * turnSpeed;
  return attacker.angle + clamp(angleDelta(attacker.angle, facing(attacker, target)), -maximumTurn, maximumTurn);
}

export function attackAngle(attacker, target, time, deltaTime, drill, lockTarget) {
  if (attacker.player && lockTarget && time < attacker.data.windup * PLAYER_TRACKING_WINDUP_RATIO) {
    return turnTowardTarget(attacker, lockTarget, deltaTime, PLAYER_TURN_SPEED);
  }
  const trackingEnd = Math.min(KNIGHT_TRACKING_SECONDS, attacker.data.windup * KNIGHT_TRACKING_WINDUP_RATIO);
  if (target && KNIGHT_ENEMIES[attacker.type] && !drill && time < trackingEnd) {
    return turnTowardTarget(attacker, target, deltaTime, KNIGHT_TURN_SPEED);
  }
  return attacker.angle;
}

export function attackFrame(attack, time) {
  return attack.windows?.findLast(window => time >= (window.poseStart || 0)) || attack.windows?.[0] || attack;
}

export function attackSweep(attack, time) {
  const progress = clamp((time - attack.windup) / attack.active, 0, 1);
  const interpolatedProgress = attack.trajectory?.interpolation === 'smooth' ? smooth(progress) : progress;
  const direction = attack.combo === 0 ? 1 : -1;
  const startAngle = attack.trajectory?.start ?? 1.15;
  const travelAngle = attack.spin ? Math.PI * 2 : attack.trajectory?.travel ?? 2.3;
  return direction * (startAngle - interpolatedProgress * travelAngle);
}

export function attackRoot(attack, time) {
  const approachDistance = (attack.approach || 0) * smooth(time / attack.windup);
  const windows = attack.windows || [attack];
  const lungeDistance = windows.reduce((total, window) => {
    const playbackRate = window.playbackRate || 1;
    const lungeStart = window.windup - LUNGE_LEAD_SECONDS / playbackRate;
    const lungeDuration = LUNGE_DURATION_SECONDS / playbackRate;
    return total + window.lunge * smooth((time - lungeStart) / lungeDuration);
  }, 0);
  return approachDistance + lungeDistance;
}
