import { BOSS_CONFIG } from '../data/witch.js';
import { clamp } from '../core/math.js';
const TAU = Math.PI * 2;
const bearing = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
export function createMagicEmitter({ world, fx, actor, target, projectiles, hazards, currentCast = () => null, projectileSpeed = () => 1, castSpeed = () => 1 }) {
  let serial = 0;
  function shoot(pattern, angle, speed, origin = actor(), color = pattern.color, radius = 0.21) {
    if (projectiles().length >= BOSS_CONFIG.projectileLimit) {
      return;
    }
    const mesh = fx.bolt(pattern, color);
    mesh.userData.patternId = pattern.id;
    const x = origin.x;
    const z = origin.z;
    mesh.position.set(x, 1, z);
    mesh.rotation.y = angle;
    projectiles().push({
      id: serial++,
      x,
      z,
      angle,
      speed: speed * (projectileSpeed()),
      radius,
      life: 5,
      pattern,
      color,
      mesh,
      vx: Math.sin(angle),
      vz: Math.cos(angle)
    });
  }
  function fan(pattern, count, spread, speed, angle = bearing(actor(), target()), origin = actor()) {
    for (let i = 0; i < count; i++) {
      shoot(pattern, angle + (i - (count - 1) / 2) * spread, speed, origin);
    }
    fx.burst(origin.x, 1.3, origin.z, pattern.color, 6, 0.8);
    fx.ring(origin.x, 1.2, origin.z, pattern.color, 0.7, 0.4, false);
  }
  function emitPattern(cast = currentCast()) {
    const pattern = cast.pattern;
    const speed = castSpeed();
    const t = (cast.time - cast.castWindup) * speed;
    if (t < 0) {
      return;
    }
    const due = (count, interval, callback) => {
      while (cast.fired < count && t + 1e-9 >= cast.fired * interval) {
        if (pattern.id !== 'thunder' && (pattern.id !== 'spiral' || cast.fired % 5 === 0)) {
          world.emit('bossAttack', actor(), { pattern: pattern.id });
        }
        callback(cast.fired++);
      }
    };
    switch (pattern.id) {
    case 'astral':
      due(5, 0.39, () => fan(pattern, 3, 0.13, 8.3));
      break;
    case 'lotus':
      due(3, 0.73, i => fan(pattern, 9, 0.135, 6.7 + i * 0.4));
      break;
    case 'frost':
      due(5, 0.34, i => fan(pattern, 7, 0.075, 10.3, bearing(actor(), target()) + (i % 2 ? 0.04 : -0.04)));
      break;
    case 'thunder':
      due(cast.extended ? 13 : 4, 0.61, i => {
        const player = target();
        const points = [{
            x: player.x,
            z: player.z
          }];
        for (const sign of [-1, 1]) {
          points.push({
            x: clamp(player.x + sign * 2.3, -11, 11),
            z: clamp(player.z + (i % 2 ? sign * 1.8 : -1), -11, 11)
          });
        }
        for (const point of points) {
          hazards().push({
            ...point,
            time: 0,
            delay: 0.9,
            radius: 1.05,
            audible: point === points[0],
            pattern,
            mesh: fx.telegraph(point.x, point.z, pattern.color, 1.05)
          });
        }
      });
      break;
    case 'eclipse':
      due(3, 0.76, i => {
        for (let j = 0; j < 32; j++) {
          shoot(pattern, j * TAU / 32 + i * 0.065, 5.5 + i * 0.6, actor(), pattern.color, 0.23);
        }
        fx.ring(actor().x, 1, actor().z, pattern.color, 2, 0.75);
      });
      break;
    case 'spiral':
      due(30, 0.095, i => {
        const angle = cast.aim + i * 0.18;
        shoot(pattern, angle, 6.5);
        shoot(pattern, angle + Math.PI, 6.5);
        if (i % 5 === 0) {
          fx.ring(actor().x, 1.2, actor().z, pattern.color, 0.7, 0.45, false);
        }
      });
      break;
    case 'prism': {
        if (!cast.portalPoints) {
          createPrismPortals(cast);
        }
        due(cast.extended ? 13 : 4, 0.48, i => {
          for (const portal of cast.portalPoints) {
            shoot(pattern, portal.angle + (i % 2 ? 0.075 : -0.075), 7.6, portal, portal.color, 0.18);
            fx.ring(portal.x, 1.1, portal.z, portal.color, 0.6, 0.4, false);
          }
        });
        break;
      }
    }
  }
  function createPrismPortals(cast = currentCast()) {
    cast.portalPoints = Array.from({ length: 6 }, (_, i) => {
      const a = i * TAU / 6 + 0.25;
      const point = {
        x: Math.sin(a) * 10.4,
        z: Math.cos(a) * 10.4,
        color: [16743886, 10456063, 7593983, 8519614, 16768130, 16753277][i]
      };
      point.angle = bearing(point, target());
      point.mesh = fx.telegraph(point.x, point.z, point.color, 0.7);
      const gate = fx.mesh('circle', point.color);
      gate.position.y = 1.1;
      gate.rotation.y = point.angle;
      gate.scale.set(0.65, 0.95, 0.65);
      point.mesh.add(gate);
      fx.portal(point.x, point.z, point.color, 0.7);
      return point;
    });
  }
  return { emitPattern, createPrismPortals };
}
