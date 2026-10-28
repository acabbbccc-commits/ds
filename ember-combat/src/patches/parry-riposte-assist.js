import { angleDelta, clamp, distance, facing, forward, lerp, smooth } from '../core/math.js';

// Change only this flag to detach the patch on the next build/reload.
export const PARRY_RIPOSTE_ASSIST_ENABLED = true;

const installed = new WeakMap();
const LIMIT = 11.5;
const CLEARANCE = 1.25;
const inside = p => Math.abs(p.x) <= LIMIT && Math.abs(p.z) <= LIMIT;
const position = a => ({ x: a.x, y: a.y, z: a.z, angle: a.angle });

function projection(p, from, to, fallback) {
  const dx = to.x - from.x, dz = to.z - from.z, length = Math.hypot(dx, dz);
  const t = length ? clamp(((p.x - from.x) * dx + (p.z - from.z) * dz) / (length * length), 0, 1) : 0;
  const point = { x: from.x + dx * t, z: from.z + dz * t };
  return { ...point, gap: distance(p, point), nx: length ? -dz / length : fallback.x, nz: length ? dx / length : fallback.z };
}

/** Per-world, reversible patch. Other CombatWorld instances keep their original rules. */
export function installParryRiposteAssist(world, { enabled = PARRY_RIPOSTE_ASSIST_ENABLED } = {}) {
  if (installed.has(world)) return installed.get(world);
  if (!enabled) return () => {};
  const descriptors = new Map();
  const originals = {};
  const order = new WeakMap();
  let sequence = 0, active = null;

  function wrap(name, implementation) {
    descriptors.set(name, Object.getOwnPropertyDescriptor(world, name));
    originals[name] = world[name];
    world[name] = implementation;
  }

  function parriedTarget() {
    return world.live().filter(e => e.canRiposte !== false && e.state === 'parried' && e.time < e.duration && e.data.parriedBy === world.player.id)
      .sort((a, b) => (order.get(b) || 0) - (order.get(a) || 0))[0];
  }

  function finishLock(session) {
    if (session.lockFinished || session.player.hp <= 0) return;
    session.lockFinished = true;
    const target = session.target.hp > 0 && world.enemies.includes(session.target)
      ? session.target : world.nearestLockTarget();
    if (world.lock !== target) {
      world.lock = target;
      if (target) world.emit('lock', target);
      else world.emit('lockReleased', session.player, { reason: '致命対象消滅' });
    }
  }

  function clearLane(session, dt) {
    const f = forward(session.target.angle), fallback = { x: -f.z, z: f.x };
    const segments = [[session.from, session.to], [session.to, session.target]];
    for (const enemy of world.live()) {
      if (enemy === session.target || session.yielding.has(enemy) || ['critical', 'victim'].includes(enemy.state)) continue;
      const paths = segments.map(([from, to]) => projection(enemy, from, to, fallback));
      const lane = paths.sort((a, b) => a.gap - b.gap)[0];
      if (lane.gap >= CLEARANCE) continue;
      const offset = (enemy.x - lane.x) * lane.nx + (enemy.z - lane.z) * lane.nz;
      const side = Math.abs(offset) > .001 ? Math.sign(offset) : enemy.id % 2 ? 1 : -1;
      let destination;
      // Try the nearer side first, then extra lateral slots for a crowd or a wall.
      for (let slot = 0; slot < 32 && !destination; slot++) {
        for (const sign of [side, -side]) {
          const p = { x: lane.x + lane.nx * sign * (CLEARANCE + slot * .8), z: lane.z + lane.nz * sign * (CLEARANCE + slot * .8) };
          if (!inside(p) || segments.some(([from, to]) => projection(p, from, to, fallback).gap < CLEARANCE - 1e-8) ||
            world.live().some(other => other !== enemy && other !== session.target &&
            distance(p, session.yielding.get(other)?.to || other) < .8)) continue;
          destination = p;
          break;
        }
      }
      if (!destination) continue;
      session.yielding.set(enemy, { from: position(enemy), to: destination, elapsed: 0 });
      world.setState(enemy, 'idle');
      world.emit('riposteYield', enemy, { for: session.target.id });
    }
    for (const [enemy, move] of session.yielding) {
      if (enemy.hp <= 0) continue;
      move.elapsed += dt;
      const t = smooth(move.elapsed / .22);
      enemy.x = lerp(move.from.x, move.to.x, t);
      enemy.z = lerp(move.from.z, move.to.z, t);
      enemy.y = world.ground(enemy.x, enemy.z);
      enemy.vy = 0;
      enemy.speed = t < 1 ? distance(move.from, move.to) / .22 : 0;
      enemy.angle = facing(enemy, session.player);
    }
  }

  wrap('setState', function(a, state, duration, data) {
    const previous = a.state;
    const result = originals.setState.call(this, a, state, duration, data);
    if (state === 'parried' && a.data.parriedBy === this.player.id) order.set(a, ++sequence);
    if (active && a === active.player && previous === 'critical' && state !== 'critical') {
      // Only a completed riposte acquires the victim; cancellation/death does not.
      if (state === 'idle' && a.hp > 0) finishLock(active);
    }
    return result;
  });

  wrap('queue', function(action, dir) {
    const target = ['light', 'kick', 'running'].includes(action) && parriedTarget();
    if (target) action = 'light';
    const result = originals.queue.call(this, action, dir);
    if (target) this.buffer.riposteTarget = target.id;
    return result;
  });

  wrap('controls', function(...args) {
    // Accept RB during successful parry recovery, even before the usual .38s buffer.
    if (this.player.state === 'parry' && this.buffer?.riposteTarget !== undefined &&
        parriedTarget()?.id === this.buffer.riposteTarget) this.buffer.at = this.clock;
    return originals.controls.apply(this, args);
  });

  wrap('startAttack', function(a, kind = 'light') {
    const target = a === this.player && kind === 'light' && this.available(a) && parriedTarget();
    if (!target) return originals.startAttack.call(this, a, kind);
    if (!this.spend(a, 20)) return false;
    this.startCritical(a, target, 'riposte');
    return true;
  });

  wrap('startCritical', function(a, target, kind) {
    if(kind==='riposte'&&target.canRiposte===false)return false;
    if (a !== this.player || kind !== 'riposte' || target.state !== 'parried' || target.data.parriedBy !== a.id || target.time >= target.duration)
      return originals.startCritical.call(this, a, target, kind);
    const from = position(a);
    let dir = forward(target.angle);
    if (!inside({ x: target.x + dir.x * 1.05, z: target.z + dir.z * 1.05 })) {
      target.angle = facing(target, { x: 0, z: 0 });
      dir = forward(target.angle);
    }
    const to = { x: target.x + dir.x * 1.05, z: target.z + dir.z * 1.05 };
    const height = Math.max(this.ground(to.x, to.z), this.ground(target.x, target.z));
    originals.startCritical.call(this, a, target, kind);
    active = { player: a, target, from, to, height, elapsed: 0,
      approach: clamp(Math.hypot(distance(from, to), from.y - height) / 12, .22, .6),
      angle: a.angle, yielding: new Map(), lockFinished: false };
    active.targetTravelRemaining = active.approach;
    // Reserve both actors immediately, but play the existing stab only after approach.
    Object.assign(a, from, { vy: 0, speed: 0 });
    target.y = height; target.vy = 0;
    this.lock = target;
    this.emit('lock', target);
    this.emit('riposteApproach', a, { target: target.id });
    clearLane(active, 0);
  });

  wrap('ai', function(a, dt) {
    if (active?.yielding.has(a)) return;
    return originals.ai.call(this, a, dt);
  });

  wrap('updateActor', function(a, dt) {
    const session = active;
    if (!session || (a !== session.player && a !== session.target)) return originals.updateActor.call(this, a, dt);
    if (a === session.player && a.state === 'critical' && session.target.hp <= 0 && !a.data.hit) this.setState(a, 'idle');
    let motionDt = dt;
    if (a === session.player && a.state === 'critical') {
      const travelDt = Math.min(dt, Math.max(0, session.approach - session.elapsed));
      session.elapsed += travelDt;
      motionDt -= travelDt;
    } else if (a === session.target && a.state === 'victim') {
      const travelDt = Math.min(dt, session.targetTravelRemaining);
      session.targetTravelRemaining -= travelDt;
      motionDt -= travelDt;
    }
    // Delay only the motion clock; status effects, regeneration and physics still tick.
    a.time -= dt - motionDt;
    const result = originals.updateActor.call(this, a, dt);
    if (a === session.player && a.state === 'critical') {
      const t = smooth(session.elapsed / session.approach);
      a.x = lerp(session.from.x, session.to.x, t);
      a.z = lerp(session.from.z, session.to.z, t);
      a.y = Math.max(this.ground(a.x, a.z), lerp(session.from.y, session.height, t));
      a.angle = session.from.angle + angleDelta(session.from.angle, session.angle) * t;
      a.vy = 0;
    } else if (a === session.target && a.state === 'victim') { a.y = session.height; a.vy = 0; }
    return result;
  });

  wrap('step', function(...args) {
    const result = originals.step.apply(this, args);
    if (result !== false && active) {
      if (active.player !== this.player || active.player.hp <= 0 ||
          (active.player.state !== 'critical' && active.target.state !== 'victim')) active = null;
      else clearLane(active, args[0]);
    }
    return result;
  });

  wrap('reset', function(...args) {
    active = null;
    return originals.reset.apply(this, args);
  });

  function uninstall() {
    if (installed.get(world) !== uninstall) return;
    // An in-flight approach completes its alignment before the original rules resume.
    if (active?.player.state === 'critical') {
      Object.assign(active.player, active.to, { y: active.height, angle: active.angle, vy: 0 });
    }
    if (active) for (const enemy of active.yielding.keys()) enemy.speed = 0;
    active = null;
    for (const [name, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(world, name, descriptor);
      else delete world[name];
    }
    installed.delete(world);
  }
  installed.set(world, uninstall);
  return uninstall;
}
