import * as THREE from 'three';
import { activationVisuals, contactVisuals, fieldVisuals } from './patch8-part-visuals.js';

const TURN = Math.PI * 2;
const MAX_BURSTS = 48;
const clamp = t => Math.max(0, Math.min(1, t));
const ease = t => 1 - (1 - t) ** 3;
const vector = (x, y, z) => new THREE.Vector3(x, y, z);
const shapeGeometry = {
  spark: () => new THREE.OctahedronGeometry(1),
  needle: () => new THREE.ConeGeometry(0.55, 2, 5),
  orb: () => new THREE.IcosahedronGeometry(1, 1),
  shard: () => new THREE.TetrahedronGeometry(1),
  stone: () => new THREE.DodecahedronGeometry(1, 0),
  tile: () => new THREE.BoxGeometry(1.4, 1.4, 0.5),
  petal: () => new THREE.SphereGeometry(1, 9, 6).scale(0.56, 1, 0.22),
  flame: () => new THREE.ConeGeometry(0.8, 2.2, 6).translate(0, 0.4, 0)
};

function strokeGeometry(points, width) {
  const path = new THREE.CurvePath();
  for (let j = 1; j < points.length; j++) path.add(new THREE.LineCurve3(points[j - 1], points[j]));
  return new THREE.TubeGeometry(path, Math.max(6, points.length * 3), width, 4);
}

function createCue(root, camera, { from = vector(0, 0, -1), radius = 1, field = false } = {}) {
  const motions = [];
  const materials = new Map();
  const billboards = [];
  const bearing = Math.atan2(from.x, from.z);

  function mesh(parent, geometry, color, opacity, delay) {
    const key = `${color}/${opacity}/${delay}`;
    if (!materials.has(key)) {
      const material = new THREE.MeshBasicMaterial({
        color, opacity, transparent: true, depthWrite: false, toneMapped: false,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending
      });
      materials.set(key, { material, opacity, delay });
    }
    const object = new THREE.Mesh(geometry, materials.get(key).material);
    parent.add(object);
    return object;
  }

  function stroke(parent, nodes, color, width, opacity, delay) {
    return mesh(parent, strokeGeometry(nodes, width), color, opacity, delay);
  }

  return {
    radius,
    ring(color, {
      from = 0.35, to = 1.12, height = 0.07, rise = 0, segments = 48, width = 0.075,
      tilt = -Math.PI / 2, yaw = 0, spin = 0, start = 0, arc = TURN, delay = 0, opacity = 0.88
    } = {}) {
      const ring = mesh(root, new THREE.RingGeometry(1 - width, 1, segments, 1, start, arc), color, opacity, delay);
      ring.rotation.order = 'YXZ';
      ring.rotation.x = tilt;
      motions.push(t => {
        const progress = ease(clamp((t - delay) / (1 - delay)));
        ring.position.y = height + rise * progress;
        ring.rotation.y = bearing + yaw;
        ring.rotation.z = t * spin;
        ring.scale.setScalar(from + (to - from) * progress);
      });
    },
    mark(symbol, color, {
      height = 1.9, rise = 0.38, size = 0.47, width = 0.042, x = 0, z = 0,
      roll = 0, turn = 0, delay = 0, opacity = 0.95, floor = false
    } = {}) {
      const group = new THREE.Group();
      const drawing = new THREE.Group();
      root.add(group);
      group.add(drawing);
      if (floor) group.rotation.x = -Math.PI / 2;
      else billboards.push(group);
      if (camera && !floor) drawing.position.x = x;
      for (const path of symbol) {
        stroke(drawing, path.map(([px, py]) => vector(px, py, 0)), color, width, opacity, delay);
      }
      motions.push(t => {
        const progress = ease(clamp((t - delay) / (1 - delay)));
        group.position.set(camera && !floor ? 0 : x, height + rise * progress, z);
        drawing.rotation.z = roll + turn * progress;
        drawing.scale.setScalar(size * (field ? 1 : 0.46 + 0.54 * progress));
      });
    },
    swarm(shape, color, {
      pieces = 6, from = 0.18, to = 0.94, height = 0.64, rise = 0.63,
      spin = 0, size = 0.13, stretch = 1, lift = 0.22, delay = 0, opacity = 0.88
    } = {}) {
      for (let index = 0; index < pieces; index++) {
        const particleDelay = delay + 0.12 * index / pieces;
        const object = mesh(root, shapeGeometry[shape](), color, opacity, particleDelay);
        const initialAngle = bearing + TURN * index / pieces;
        const variation = 0.85 + (index % 3) * 0.14;
        motions.push(t => {
          const progress = field ? t : ease(clamp((t - particleDelay) / (1 - particleDelay)));
          const angle = initialAngle + progress * spin;
          const range = from + (to - from) * progress;
          object.position.set(Math.sin(angle) * range,
            height + rise * progress * variation + lift * Math.sin(Math.PI * progress),
            Math.cos(angle) * range);
          object.rotation.set(progress * 1.7 * (index % 2), angle, progress * (index % 2 ? -1 : 1));
          const scale = size * variation * (field ? 1 : 0.5 + 0.5 * Math.sin(progress * 2.35));
          object.scale.set(scale, scale * stretch, scale);
        });
      }
    },
    trace(color, {
      height = 1.02, arch = 0.37, side = 0, jagged = 0, width = 0.042, delay = 0,
      reverse = false, shape = 'spark', stretch = 1
    } = {}) {
      const sideAxis = vector(Math.cos(bearing), 0, -Math.sin(bearing));
      const points = Array.from({ length: 9 }, (_, i) => {
        const t = i / 8;
        const bend = Math.sin(Math.PI * t);
        const point = from.clone().multiplyScalar(1 - t);
        point.y += height + bend * arch;
        return point.addScaledVector(sideAxis, (side + (i % 2 ? jagged : -jagged)) * bend);
      });
      const path = new THREE.CatmullRomCurve3(reverse ? points.toReversed() : points);
      const trail = mesh(root, new THREE.TubeGeometry(path, 24, width, 5), color, 0.59, delay);
      const head = mesh(root, shapeGeometry[shape](), color, 0.98, delay);
      trail.geometry.setDrawRange(0, 0);
      motions.push(t => {
        const travel = ease(clamp((t - delay) / (0.72 - delay)));
        trail.geometry.setDrawRange(0, 30 * Math.ceil(travel * 24));
        head.position.copy(path.getPoint(travel));
        head.quaternion.setFromUnitVectors(vector(0, 1, 0), path.getTangent(travel));
        head.scale.set(width * 3, width * 3 * stretch, width * 3);
      });
    },
    frame(t, fade = 1) {
      for (const motion of motions) motion(t);
      if (camera) {
        for (const billboard of billboards) billboard.quaternion.copy(camera.quaternion);
      }
      for (const { material, opacity, delay } of materials.values()) {
        const appear = delay === 0 || field ? 1 : clamp((t - delay) * 16);
        material.opacity = opacity * appear * fade;
      }
    }
  };
}

export function createPatch8PartEffects(scene) {
  if (!scene?.scene) return null;
  const root = new THREE.Group();
  root.name = 'patch8-part-effects';
  scene.scene.add(root);
  const active = [];

  function remove(burst) {
    const materials = new Set();
    burst.group.removeFromParent();
    burst.group.traverse(object => {
      object.geometry?.dispose();
      if (object.material) materials.add(object.material);
    });
    for (const material of materials) material.dispose();
  }

  function clear() {
    for (const burst of active.splice(0)) remove(burst);
  }

  return {
    play(id, target, { player, from, phase } = {}) {
      const recipes = phase === 'pulse' ? fieldVisuals :
        phase === 'activate' || phase === 'summon' ? activationVisuals : contactVisuals[phase];
      if (!target || !recipes || !Object.hasOwn(recipes, id)) return;
      const recipe = phase === 'pulse' ? recipes[id].pulse : recipes[id];
      const { anchor, draw, duration } = recipe;
      const origin = anchor === 'player' ? player ?? target : target;
      const source = anchor === 'player' && target !== origin ? target : from ?? player;
      const offset = source ? vector(source.x - origin.x, source.y - origin.y, source.z - origin.z) : vector(0, 0, 0);
      if (offset.lengthSq() < 0.0001) {
        offset.set(Math.sin(origin.angle ?? 0), 0, Math.cos(origin.angle ?? 0)).multiplyScalar(-0.95);
      }
      const group = new THREE.Group();
      group.name = id;
      group.position.set(origin.x, origin.y + 0.03, origin.z);
      const cue = createCue(group, scene.camera, { from: offset, radius: target.radius });
      draw(cue);
      cue.frame(0);
      if (active.length >= MAX_BURSTS) remove(active.shift());
      root.add(group);
      active.push({ group, cue, duration, age: 0 });
    },
    field(id) {
      if (!Object.hasOwn(fieldVisuals, id)) return null;
      const visual = fieldVisuals[id];
      return (root, { radius }) => {
        const cue = createCue(root, null, { radius, field: true });
        visual.ambient(cue);
        return (age, pulse) => cue.frame(0.5 - 0.5 * Math.cos(age * 3), 0.72 + pulse * 0.28);
      };
    },
    update(dt) {
      for (let index = active.length - 1; index >= 0; index--) {
        const burst = active[index];
        burst.age += dt;
        const t = burst.age / burst.duration;
        if (t >= 1) {
          remove(burst);
          active.splice(index, 1);
        } else {
          burst.cue.frame(t, clamp((1 - t) * 3.4));
        }
      }
    },
    clear,
    dispose() {
      clear();
      root.removeFromParent();
    }
  };
}
