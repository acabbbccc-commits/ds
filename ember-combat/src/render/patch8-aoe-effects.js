import * as THREE from 'three';

const TAU = Math.PI * 2;
const point = (angle, radius, height = 0) => new THREE.Vector3(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
const colorOptions = (color, opacity) => ({
  color, opacity, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending
});

function mesh(parent, geometry, color, opacity) {
  const object = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ ...colorOptions(color, opacity), side: THREE.DoubleSide }));
  parent.add(object);
  return object;
}

function ring(parent, radius, color, opacity, { width = 0.045, segments = 48 } = {}) {
  const object = mesh(parent, new THREE.RingGeometry(radius * (1 - width), radius, segments), color, opacity);
  object.rotation.x = -Math.PI / 2;
  return object;
}

function line(parent, points, color, opacity) {
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const object = new THREE.Line(geometry, new THREE.LineBasicMaterial(colorOptions(color, opacity)));
  parent.add(object);
  return object;
}

function radial(parent, count, create) {
  return Array.from({ length: count }, (_, index) => {
    const angle = index * TAU / count;
    return create(parent, angle, index);
  });
}

export const areaVisuals = {
  aoe_gravity(parent, { radius, color }) {
    const vortex = new THREE.Group();
    parent.add(vortex);
    const core = mesh(vortex, new THREE.IcosahedronGeometry(0.27, 1), 0xda9cff, 0.86);
    core.position.y = 0.44;
    radial(vortex, 5, (group, angle) => line(group, Array.from({ length: 39 }, (_, i) => {
      const t = i / 38;
      return point(angle + t * 3.6, radius * (0.08 + 0.87 * t), 0.05 + 0.42 * (1 - t) ** 2);
    }), color, 0.9));
    const swirl = ring(parent, radius * 0.72, color, 0.54);
    return (age, pulse) => {
      vortex.rotation.y = -age * 3.4;
      core.rotation.z = age * 2;
      core.scale.setScalar(1 + pulse * 0.65);
      swirl.scale.setScalar(1.14 - pulse * 0.32);
    };
  },

  aoe_preserve(parent, { radius, color }) {
    const hex = ring(parent, radius * 0.95, color, 0.85, { segments: 6 });
    const crystals = radial(parent, 6, (group, angle, i) => {
      const crystal = mesh(group, new THREE.OctahedronGeometry(0.23), i % 2 ? color : 0xe0ffff, 0.85);
      crystal.position.copy(point(angle, radius * 0.79, 0.28));
      return crystal;
    });
    return (age, pulse) => {
      hex.material.opacity = 0.5 + pulse * 0.45;
      crystals.forEach((crystal, i) => {
        crystal.rotation.y = age + i;
        crystal.position.y = 0.24 + 0.16 * Math.sin(age * 3 + i) + pulse * 0.17;
        crystal.scale.y = 1.4 + pulse;
      });
    };
  },

  aoe_poison(parent, { radius, color }) {
    const pool = ring(parent, radius * 0.78, color, 0.62, { width: 0.17 });
    const bubbles = radial(parent, 13, (group, angle, i) => {
      const bubble = mesh(group, new THREE.SphereGeometry(0.12 + i % 3 * 0.04, 8, 5), i % 2 ? color : 0xf3ff96, 0.55);
      bubble.position.copy(point(angle, radius * (0.31 + (i % 5) * 0.125)));
      return bubble;
    });
    return (age, pulse) => {
      pool.material.opacity = 0.3 + pulse * 0.66;
      bubbles.forEach((bubble, i) => {
        const rise = (age * 1.4 + i * 0.29) % 1;
        bubble.position.y = rise * (0.62 + pulse * 0.56);
        bubble.scale.setScalar(0.45 + rise * 0.64 + pulse * 0.5);
        bubble.material.opacity = 0.81 - rise * 0.57;
      });
    };
  },

  venom_mist(parent, { radius, color }) {
    const drift = new THREE.Group();
    parent.add(drift);
    const edge = ring(parent, radius * 0.96, color, 0.49, { width: 0.08, segments: 24 });
    const clouds = radial(drift, 9, (group, angle, index) => {
      const cloud = mesh(group, new THREE.IcosahedronGeometry(0.6 + index % 3 * 0.1, 2), color, 0.22);
      cloud.position.copy(point(angle, radius * (0.32 + index % 4 * 0.12)));
      return cloud;
    });
    const spores = radial(drift, 11, (group, angle, index) => {
      const spore = mesh(group, new THREE.OctahedronGeometry(0.055), 0xe0fa9f, 0.72);
      spore.position.copy(point(angle, radius * (0.21 + index % 4 * 0.14)));
      return spore;
    });
    return (age, pulse) => {
      drift.rotation.y = age * 0.48;
      edge.rotation.z = -age * 0.21;
      edge.material.opacity = 0.46 + 0.41 * pulse;
      clouds.forEach((cloud, index) => {
        const billow = Math.sin(age * 2.6 + index * 1.9);
        cloud.position.y = 0.44 + billow * 0.17;
        cloud.scale.set(1.17 + pulse * 0.12, 0.47 + billow * 0.14 + pulse * 0.24, 1.02);
        cloud.material.opacity = 0.15 + 0.08 * billow + 0.16 * pulse;
      });
      spores.forEach((spore, index) => {
        const rise = (age * 0.62 + index * 0.28) % 1;
        spore.position.y = 0.15 + rise * 1.04;
        spore.material.opacity = 0.74 * (1 - rise) + pulse * 0.2;
      });
    };
  },

  aoe_echo(parent, { radius, color }) {
    const mirror = ring(parent, radius * 0.75, 0xffd5fa, 0.9, { segments: 4, width: 0.08 });
    const echoes = [0.24, 0.46, 0.73].map(fraction => ring(parent, radius * fraction, color, 0.5));
    echoes.forEach((echo, index) => { echo.position.y = 0.04 + index * 0.09; });
    return (age, pulse) => {
      mirror.rotation.z = age * 1.1;
      echoes.forEach((echo, index) => {
        echo.scale.setScalar(0.9 + 0.07 * Math.sin(age * 5 - index) + pulse * 0.34);
        echo.material.opacity = 0.28 + pulse * 0.62;
      });
    };
  },

  aoe_fissure(parent, { radius, color }) {
    const cracks = radial(parent, 9, (group, angle) => line(group, [
      point(angle, 0.09, 0.02), point(angle + 0.17, radius * 0.39, 0.025),
      point(angle - 0.13, radius * 0.62, 0.03), point(angle + 0.08, radius * 0.98, 0.02)
    ], color, 0.7));
    const stones = radial(parent, 9, (group, angle, i) => {
      const stone = mesh(group, new THREE.DodecahedronGeometry(0.12 + i % 3 * 0.055), i % 2 ? color : 0xef8248, 0.88);
      stone.position.copy(point(angle, radius * (0.58 + i % 3 * 0.14)));
      return stone;
    });
    return (age, pulse) => {
      cracks.forEach(crack => { crack.material.opacity = 0.38 + pulse * 0.62; });
      stones.forEach((stone, index) => {
        stone.position.y = Math.max(0, (0.34 - Math.abs(age - 0.69) * 2.4)) * (1 + index % 3) * 0.66;
        stone.rotation.set(age * 4 + index, age * 3, index);
      });
    };
  },

  aoe_wave(parent, { radius, interval, color }) {
    const crest = ring(parent, radius, color, 0.94, { width: 0.095 });
    const arcs = radial(parent, 12, (group, angle) => line(group, [
      point(angle - 0.09, radius * 0.84, 0.03), point(angle, radius * 0.98, 0.09),
      point(angle + 0.04, radius * 0.89, 0.04), point(angle + 0.13, radius, 0.14)
    ], 0xcdedff, 0.93));
    crest.position.y = 0.065;
    return age => {
      const progress = Math.min(1, age / (interval * 4));
      const opacity = Math.max(0, 1 - (age - interval * 4) / 0.19);
      crest.scale.setScalar(Math.max(0.025, progress));
      crest.material.opacity = Math.min(0.94, opacity);
      for (const arc of arcs) {
        arc.scale.setScalar(progress);
        arc.material.opacity = Math.min(0.93, opacity);
      }
    };
  },

  aoe_barrier(parent, field) {
    const { radius, color } = field;
    const dome = mesh(parent, new THREE.SphereGeometry(radius, 28, 12, 0, TAU, 0, Math.PI / 2), color, 0.2);
    dome.scale.y = 0.91;
    const bands = [0.44, 0.93, 1.44].map(height => {
      const band = ring(parent, Math.sqrt(radius ** 2 - (height / dome.scale.y) ** 2), color, 0.55);
      band.position.y = height;
      return band;
    });
    return (_age, pulse) => {
      dome.material.opacity = (field.charges ? 0.15 : 0.035) + pulse * 0.43;
      bands.forEach(band => { band.material.opacity = (field.charges ? 0.5 : 0.1) + pulse * 0.44; });
    };
  },

  aoe_prism(parent, field) {
    const spectrum = [0xffa260, 0x90eef4, 0xe2a4ff];
    const pillars = radial(parent, 6, (group, angle, i) => {
      const pillar = mesh(group, new THREE.OctahedronGeometry(0.23), spectrum[i % 3], 0.9);
      pillar.position.copy(point(angle, field.radius * 0.78, 0.91));
      pillar.scale.y = 2.4;
      return pillar;
    });
    const frame = ring(parent, field.radius * 0.88, field.color, 0.84, { segments: 6, width: 0.08 });
    return (age, pulse) => {
      frame.material.opacity = field.charges ? 0.7 : 0.16;
      pillars.forEach((pillar, i) => {
        pillar.rotation.y = age * 2 + i;
        pillar.position.y = 0.76 + 0.13 * Math.sin(age * 3 + i) + pulse * 0.28;
        pillar.material.opacity = i % 3 < field.charges ? 0.86 : 0.14 + pulse * 0.55;
      });
    };
  },

  aoe_hourglass(parent, { radius, color }) {
    const dial = ring(parent, radius * 0.93, color, 0.82, { segments: 12 });
    radial(parent, 12, (group, angle) => line(group, [point(angle, radius * 0.76, 0.04), point(angle, radius * 0.93, 0.04)], color, 0.9));
    const hand = line(parent, [point(0, 0, 0.09), point(0, radius * 0.81, 0.09)], 0xfff3c5, 0.95);
    const sand = mesh(parent, new THREE.ConeGeometry(0.28, 0.47, 8), color, 0.93);
    const sandTop = mesh(parent, new THREE.ConeGeometry(0.28, 0.47, 8), color, 0.93);
    sand.position.y = 0.32;
    sandTop.position.y = 0.79;
    sandTop.rotation.x = Math.PI;
    return (age, pulse) => {
      hand.rotation.y = -age * TAU / 0.6;
      dial.material.opacity = 0.53 + pulse * 0.47;
      sand.rotation.y = sandTop.rotation.y = age * 4;
    };
  },

  aoe_death_nova(parent, field) {
    const sparks = radial(parent, 10, (group, angle, i) => {
      const spark = mesh(group, new THREE.TetrahedronGeometry(0.11), i % 2 ? field.color : 0xffbf84, 0.73);
      spark.position.copy(point(angle, field.radius * 0.92, 0.15));
      return spark;
    });
    const blast = new THREE.Group();
    parent.add(blast);
    const flash = ring(blast, 2.1, field.color, 0.97, { width: 0.12 });
    const rays = radial(blast, 12, (group, angle) => line(group, [point(angle, 0.18, 0.07), point(angle, 2.1, 0.27)], 0xffb393, 0.78));
    return age => {
      const elapsed = age - (field.detonatedAt ?? -Infinity);
      blast.visible = elapsed >= 0 && elapsed < 0.45;
      if (blast.visible) {
        const { x, y, z } = field.fallen;
        blast.position.set(x - field.x, y - field.y + 0.045, z - field.z);
        blast.scale.setScalar(Math.min(1, 0.15 + elapsed * 4.2));
        flash.material.opacity = 1 - elapsed / 0.45;
        rays.forEach(ray => { ray.material.opacity = flash.material.opacity * 0.78; });
      }
      sparks.forEach((spark, index) => {
        spark.position.y = 0.19 + 0.16 * Math.sin(age * 5 + index);
        spark.rotation.z = age * 2 + index;
        spark.material.opacity = field.detonated ? 0.12 : 0.78;
      });
    };
  }
};
