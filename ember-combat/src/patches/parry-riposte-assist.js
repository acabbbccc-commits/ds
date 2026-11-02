import { installMethodLayer } from '../core/method-layers.js';
import {
  angleDelta,
  clamp,
  distance,
  facing,
  forward,
  lerp,
  smooth
} from '../core/math.js';
export const PARRY_RIPOSTE_ASSIST_ENABLED = true;
const installed = new WeakMap();
const ARENA_HALF_EXTENT = 11.5;
const RIPOSTE_LANE_CLEARANCE = 1.25;
const isInsideArena = p => Math.abs(p.x) <= ARENA_HALF_EXTENT && Math.abs(p.z) <= ARENA_HALF_EXTENT;
const capturePosition = a => ({
  x: a.x,
  y: a.y,
  z: a.z,
  angle: a.angle
});

function projectOntoPath(p, from, to, fallback) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const length = Math.hypot(dx, dz);
  const interpolation = length ? clamp(((p.x - from.x) * dx + (p.z - from.z) * dz) / (length * length), 0, 1) : 0;
  const point = {
    x: from.x + dx * interpolation,
    z: from.z + dz * interpolation
  };
  return {
    ...point,
    gap: distance(p, point),
    nx: length ? -dz / length : fallback.x,
    nz: length ? dx / length : fallback.z
  };
}

export function installParryRiposteAssist(world, {
  enabled = PARRY_RIPOSTE_ASSIST_ENABLED
} = {}) {
  if (installed.has(world)) {
    return installed.get(world);
  }
  if (!enabled) {
    return () => {
    };
  }
  const removers = [];
  const originals = {};
  const order = new WeakMap();
  let sequence = 0;
  let active = null;
  function replaceWorldMethod(name, implementation) {
    removers.push(installMethodLayer(world, name, next => {
      originals[name] = next;
      return implementation;
    }));
  }
  function mostRecentlyParriedTarget() {
    return world.live().filter(e => e.canRiposte !== false && e.state === 'parried' && e.time < e.duration && e.data.parriedBy === world.player.id).sort((a, b) => (order.get(b) || 0) - (order.get(a) || 0))[0];
  }
  function restoreLockAfterRiposte(session) {
    if (session.lockFinished || session.player.hp <= 0) {
      return;
    }
    session.lockFinished = true;
    const target = session.target.hp > 0 && world.enemies.includes(session.target) ? session.target : world.nearestLockTarget();
    if (world.lock !== target) {
      world.lock = target;
      if (target) {
        world.emit('lock', target);
      } else {
        world.emit('lockReleased', session.player, { reason: '致命対象消滅' });
      }
    }
  }
  function moveBystandersOutOfRipostePath(session, deltaTime) {
    const targetForward = forward(session.target.angle);
    const fallback = {
      x: -targetForward.z,
      z: targetForward.x
    };
    const segments = [
      [
        session.from,
        session.to
      ],
      [
        session.to,
        session.target
      ]
    ];
    for (const enemy of world.live()) {
      if (enemy === session.target || session.yielding.has(enemy) || ['critical', 'victim'].includes(enemy.state)) {
        continue;
      }
      const paths = segments.map(([from, to]) => projectOntoPath(enemy, from, to, fallback));
      const lane = paths.sort((a, b) => a.gap - b.gap)[0];
      if (lane.gap >= RIPOSTE_LANE_CLEARANCE) {
        continue;
      }
      const offset = (enemy.x - lane.x) * lane.nx + (enemy.z - lane.z) * lane.nz;
      const side = Math.abs(offset) > 0.001 ? Math.sign(offset) : enemy.id % 2 ? 1 : -1;
      let destination;
      for (let slot = 0; slot < 32 && !destination; slot++) {
        for (const sign of [side, -side]) {
          const p = {
            x: lane.x + lane.nx * sign * (RIPOSTE_LANE_CLEARANCE + slot * 0.8),
            z: lane.z + lane.nz * sign * (RIPOSTE_LANE_CLEARANCE + slot * 0.8)
          };
          if (!isInsideArena(p) || segments.some(([from, to]) => projectOntoPath(p, from, to, fallback).gap < RIPOSTE_LANE_CLEARANCE - 1e-8) || world.live().some(other => other !== enemy && other !== session.target && distance(p, session.yielding.get(other)?.to || other) < 0.8)) {
            continue;
          }
          destination = p;
          break;
        }
      }
      if (!destination) {
        continue;
      }
      session.yielding.set(enemy, {
        from: capturePosition(enemy),
        to: destination,
        elapsed: 0
      });
      world.setState(enemy, 'idle');
      world.emit('riposteYield', enemy, { for: session.target.id });
    }
    for (const [enemy, move] of session.yielding) {
      if (enemy.hp <= 0) {
        continue;
      }
      move.elapsed += deltaTime;
      const interpolation = smooth(move.elapsed / 0.22);
      enemy.x = lerp(move.from.x, move.to.x, interpolation);
      enemy.z = lerp(move.from.z, move.to.z, interpolation);
      enemy.y = world.ground(enemy.x, enemy.z);
      enemy.vy = 0;
      enemy.speed = interpolation < 1 ? distance(move.from, move.to) / 0.22 : 0;
      enemy.angle = facing(enemy, session.player);
    }
  }
  replaceWorldMethod('setState', function (a, state, duration, data) {
    const previous = a.state;
    const result = originals.setState.call(this, a, state, duration, data);
    if (state === 'parried' && a.data.parriedBy === this.player.id) {
      order.set(a, ++sequence);
    }
    if (active && a === active.player && previous === 'critical' && state !== 'critical') {
      if (state === 'idle' && a.hp > 0) {
        restoreLockAfterRiposte(active);
      }
    }
    return result;
  });
  replaceWorldMethod('queue', function (action, dir) {
    const target = ['light', 'kick', 'running'].includes(action) && mostRecentlyParriedTarget();
    if (target) {
      action = 'light';
    }
    const result = originals.queue.call(this, action, dir);
    if (target && this.buffer?.action === 'light') {
      this.buffer.riposteTarget = target.id;
    }
    return result;
  });
  replaceWorldMethod('controls', function (...args) {
    if (this.player.state === 'parry' && this.buffer?.riposteTarget !== undefined && mostRecentlyParriedTarget()?.id === this.buffer.riposteTarget) {
      this.buffer.at = this.clock;
    }
    return originals.controls.apply(this, args);
  });
  replaceWorldMethod('startAttack', function (a, kind = 'light') {
    const target = a === this.player && kind === 'light' && this.available(a) && mostRecentlyParriedTarget();
    if (!target) {
      return originals.startAttack.call(this, a, kind);
    }
    if (!this.staminaState.allowsCritical(a, target, 'riposte')) {
      return false;
    }
    this.startCritical(a, target, 'riposte');
    return true;
  });
  replaceWorldMethod('startCritical', function (a, target, kind) {
    if (!this.staminaState.allowsCritical(a, target, kind) || kind === 'riposte' && target.canRiposte === false) {
      return false;
    }
    if (a !== this.player || kind !== 'riposte' || target.state !== 'parried' || target.data.parriedBy !== a.id || target.time >= target.duration) {
      return originals.startCritical.call(this, a, target, kind);
    }
    const from = capturePosition(a);
    let dir = forward(target.angle);
    if (!isInsideArena({
        x: target.x + dir.x * 1.05,
        z: target.z + dir.z * 1.05
      })) {
      target.angle = facing(target, {
        x: 0,
        z: 0
      });
      dir = forward(target.angle);
    }
    const to = {
      x: target.x + dir.x * 1.05,
      z: target.z + dir.z * 1.05
    };
    const height = Math.max(this.ground(to.x, to.z), this.ground(target.x, target.z));
    if (originals.startCritical.call(this, a, target, kind) === false) return false;
    active = {
      player: a,
      target,
      from,
      to,
      height,
      elapsed: 0,
      approach: clamp(Math.hypot(distance(from, to), from.y - height) / 12, 0.22, 0.6),
      angle: a.angle,
      yielding: new Map(),
      lockFinished: false
    };
    active.targetTravelRemaining = active.approach;
    Object.assign(a, from, {
      vy: 0,
      speed: 0
    });
    target.y = height;
    target.vy = 0;
    this.lock = target;
    this.emit('lock', target);
    this.emit('riposteApproach', a, { target: target.id });
    moveBystandersOutOfRipostePath(active, 0);
    return true;
  });
  replaceWorldMethod('ai', function (a, deltaTime) {
    if (active?.yielding.has(a)) {
      return;
    }
    return originals.ai.call(this, a, deltaTime);
  });
  replaceWorldMethod('updateActor', function (a, deltaTime) {
    const session = active;
    if (!session || a !== session.player && a !== session.target) {
      return originals.updateActor.call(this, a, deltaTime);
    }
    if (a === session.player && a.state === 'critical' && session.target.hp <= 0 && !a.data.hit) {
      this.setState(a, 'idle');
    }
    let motionDt = deltaTime;
    if (a === session.player && a.state === 'critical') {
      const travelDt = Math.min(deltaTime, Math.max(0, session.approach - session.elapsed));
      session.elapsed += travelDt;
      motionDt -= travelDt;
    } else if (a === session.target && a.state === 'victim') {
      const travelDt = Math.min(deltaTime, session.targetTravelRemaining);
      session.targetTravelRemaining -= travelDt;
      motionDt -= travelDt;
    }
    a.time -= deltaTime - motionDt;
    const result = originals.updateActor.call(this, a, deltaTime);
    if (a === session.player && a.state === 'critical') {
      const interpolation = smooth(session.elapsed / session.approach);
      a.x = lerp(session.from.x, session.to.x, interpolation);
      a.z = lerp(session.from.z, session.to.z, interpolation);
      a.y = Math.max(this.ground(a.x, a.z), lerp(session.from.y, session.height, interpolation));
      a.angle = session.from.angle + angleDelta(session.from.angle, session.angle) * interpolation;
      a.vy = 0;
    } else if (a === session.target && a.state === 'victim') {
      a.y = session.height;
      a.vy = 0;
    }
    return result;
  });
  replaceWorldMethod('step', function (...args) {
    const result = originals.step.apply(this, args);
    if (result !== false && active) {
      if (active.player !== this.player || active.player.hp <= 0 || active.player.state !== 'critical' && active.target.state !== 'victim') {
        active = null;
      } else {
        moveBystandersOutOfRipostePath(active, args[0]);
      }
    }
    return result;
  });
  replaceWorldMethod('reset', function (...args) {
    active = null;
    return originals.reset.apply(this, args);
  });
  function uninstall() {
    if (installed.get(world) !== uninstall) {
      return;
    }
    if (active?.player.state === 'critical') {
      Object.assign(active.player, active.to, {
        y: active.height,
        angle: active.angle,
        vy: 0
      });
    }
    if (active) {
      for (const enemy of active.yielding.keys()) {
        enemy.speed = 0;
      }
    }
    active = null;
    for (const remove of removers.reverse()) remove();
    installed.delete(world);
  }
  installed.set(world, uninstall);
  return uninstall;
}
