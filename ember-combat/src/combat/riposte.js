import {
  angleDelta,
  clamp,
  distance,
  facing,
  forward,
  lerp,
  smooth
} from '../core/math.js';
import { WEAPONS } from '../data/weapons.js';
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

export class RiposteState {
  constructor(world) {
    Object.defineProperty(this, 'world', { value: world });
    this.active = null;
    this.sequence = 0;
  }
  mostRecentlyParriedTarget() {
    const world = this.world;
    return world.live().filter(e => e.canRiposte !== false && e.state === 'parried' && e.time < e.duration && e.data.parriedBy === world.player.id).sort((a, b) => (b.data.riposteOrder || 0) - (a.data.riposteOrder || 0))[0];
  }
  restoreLockAfterRiposte(session) {
    const world = this.world;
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
  moveBystandersOutOfRipostePath(session, deltaTime) {
    const world = this.world;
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
  stateChanged(a, state, previous) {
    const world = this.world;
    if (state === 'parried' && a.data.parriedBy === world.player.id) {
      a.data.riposteOrder = ++this.sequence;
    }
    if (this.active && a === this.active.player && previous === 'critical' && state !== 'critical') {
      if (state === 'idle' && a.hp > 0) {
        this.restoreLockAfterRiposte(this.active);
      }
    }
  }
  queueTarget(action) {
    return ['light', 'kick', 'running'].includes(action) && this.mostRecentlyParriedTarget();
  }
  refreshBuffer() {
    const world = this.world;
    if (world.player.state === 'parry' && world.buffer?.riposteTarget !== undefined && this.mostRecentlyParriedTarget()?.id === world.buffer.riposteTarget) {
      world.buffer.at = world.clock;
    }
  }
  attackTarget(a, kind) {
    const world = this.world;
    return a === world.player && ['light', 'running'].includes(kind) && world.available(a) && this.mostRecentlyParriedTarget();
  }
  prepareCritical(a, target, kind) {
    const world = this.world;
    if (a !== world.player || kind !== 'riposte' || target.state !== 'parried' || target.data.parriedBy !== a.id || target.time >= target.duration) {
      return null;
    }
    const from = capturePosition(a);
    const spacing = WEAPONS[a.weapon].criticalSpacing;
    let dir = forward(target.angle);
    if (!isInsideArena({
        x: target.x + dir.x * spacing,
        z: target.z + dir.z * spacing
      })) {
      target.angle = facing(target, {
        x: 0,
        z: 0
      });
      dir = forward(target.angle);
    }
    const to = {
      x: target.x + dir.x * spacing,
      z: target.z + dir.z * spacing
    };
    const height = Math.max(world.ground(to.x, to.z), world.ground(target.x, target.z));
    return { from, to, height };
  }
  beginCritical(a, target, { from, to, height }) {
    const world = this.world;
    this.active = {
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
    this.active.targetTravelRemaining = this.active.approach;
    Object.assign(a, from, {
      vy: 0,
      speed: 0
    });
    target.y = height;
    target.vy = 0;
    world.lock = target;
    world.emit('lock', target);
    world.emit('riposteApproach', a, { target: target.id });
    this.moveBystandersOutOfRipostePath(this.active, 0);
  }
  beforeActorUpdate(a, deltaTime) {
    const world = this.world;
    const session = this.active;
    if (!session || a !== session.player && a !== session.target) return;
    if (a === session.player && a.state === 'critical' && session.target.hp <= 0 && !a.data.hit) {
      world.setState(a, 'idle');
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
  }
  afterActorUpdate(a) {
    const world = this.world;
    const session = this.active;
    if (!session || a !== session.player && a !== session.target) return;
    if (a === session.player && a.state === 'critical') {
      const interpolation = smooth(session.elapsed / session.approach);
      a.x = lerp(session.from.x, session.to.x, interpolation);
      a.z = lerp(session.from.z, session.to.z, interpolation);
      a.y = Math.max(world.ground(a.x, a.z), lerp(session.from.y, session.height, interpolation));
      a.angle = session.from.angle + angleDelta(session.from.angle, session.angle) * interpolation;
      a.vy = 0;
    } else if (a === session.target && a.state === 'victim') {
      a.y = session.height;
      a.vy = 0;
    }
  }
  afterStep(result, deltaTime) {
    const world = this.world;
    if (result !== false && this.active) {
      if (this.active.player !== world.player || this.active.player.hp <= 0 || this.active.player.state !== 'critical' && this.active.target.state !== 'victim') {
        this.active = null;
      } else {
        this.moveBystandersOutOfRipostePath(this.active, deltaTime);
      }
    }
  }
}
