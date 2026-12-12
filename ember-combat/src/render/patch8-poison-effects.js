import * as THREE from 'three';

const TAU = Math.PI * 2;
const MAX_EFFECTS = 48;
const easeOut = t => 1 - (1 - t) ** 3;
const clampProgress = t => Math.max(0, Math.min(1, t));

function ripple(cue, color, { sides = 40, count = 1, from = 0.2, to = 1.1, y = 0.09, spin = 0, width = 0.09, delay = 0 } = {}) {
  for (let index = 0; index < count; index++) {
    const ring = cue.mesh(`ring/${sides}/${width}`, color, index ? 0.55 : 0.9);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = y + index * 0.055;
    cue.animate(t => {
      const start = delay + index * 0.15;
      const progress = clampProgress((t - start) / (1 - start));
      ring.visible = t >= start;
      ring.scale.setScalar(THREE.MathUtils.lerp(from, to, easeOut(progress)));
      ring.rotation.z = spin * progress + index * 0.18;
    });
  }
}

function motes(cue, shape, color, { count = 8, from = 0.1, to = 0.9, y = 0.1, rise = 0.8, spin = 0,
  size = 0.1, stretch = 1, lift = 0.18, delay = 0, opacity = 0.85, pitch = 0 } = {}) {
  for (let index = 0; index < count; index++) {
    const mote = cue.mesh(shape, color, opacity);
    const angle = index * TAU / count;
    cue.animate(t => {
      const start = delay + index % 3 * 0.045;
      const progress = clampProgress((t - start) / (1 - start));
      const bearing = angle + progress * spin;
      const radius = THREE.MathUtils.lerp(from, to, easeOut(progress));
      mote.visible = t >= start;
      mote.position.set(Math.cos(bearing) * radius, y + rise * progress + lift * Math.sin(Math.PI * progress), Math.sin(bearing) * radius);
      const scale = size * (1 - 0.5 * progress) * (1 + index % 3 * 0.15);
      mote.scale.set(scale, scale * stretch, scale);
      mote.rotation.set(pitch, Math.PI / 2 - bearing, 0, 'YXZ');
    });
  }
}

function slash(cue, color, tilt, { size = 0.88, delay = 0, y = 0.94 } = {}) {
  const swing = new THREE.Group();
  swing.rotation.y = cue.bearing;
  swing.position.y = y;
  cue.root.add(swing);
  const arc = cue.mesh('crescent', color, 0.93);
  swing.add(arc);
  cue.animate(t => {
    const progress = clampProgress((t - delay) / (1 - delay));
    arc.visible = t >= delay;
    arc.rotation.set(0.22, 0.33 * Math.sin(progress * Math.PI), tilt - 1.85 * progress);
    arc.scale.setScalar(size * (0.62 + 0.58 * easeOut(progress)));
  });
}

function trail(cue, shape, color, { height, size, arc, count = 5 }) {
  const launch = cue.from.clone();
  launch.y += height;
  const landing = new THREE.Vector3(0, height, 0);
  for (let index = 0; index < count; index++) {
    const node = cue.mesh(shape, color, 0.9 - index * 0.11);
    const scale = size * (1 - index * 0.12);
    node.scale.set(scale, scale * (shape === 'seed' ? 1.6 : 1), scale);
    cue.animate(t => {
      const progress = clampProgress((t - index * 0.06) / 0.69);
      node.visible = t >= index * 0.06 && progress < 1;
      node.position.lerpVectors(launch, landing, progress);
      node.position.y += Math.sin(progress * Math.PI) * arc;
      node.rotation.set(progress * TAU, progress * 2, index * 0.18);
    });
  }
}

const visuals = {
  venom_extract: [0.66, cue => {
    motes(cue, 'drop', 0x75ee67, { count: 5, from: 0.36, to: 0.61, y: 1.85, rise: -1.55, lift: 0, size: 0.14, stretch: 1.85 });
    ripple(cue, 0xc7ff78, { to: 0.67, delay: 0.51, width: 0.14 });
  }],
  venom_needles: [0.37, cue => {
    const needle = cue.mesh('fang', 0xd8ffb6);
    needle.scale.set(0.08, 0.65, 0.08);
    needle.rotation.order = 'YXZ';
    needle.rotation.set(Math.PI / 2, cue.bearing + Math.PI, 0);
    cue.animate(t => {
      const travel = 1.25 * (1 - easeOut(t));
      needle.position.set(Math.sin(cue.bearing) * travel + Math.cos(cue.bearing) * cue.strikeOffset,
        0.7 + cue.strikeOffset, Math.cos(cue.bearing) * travel - Math.sin(cue.bearing) * cue.strikeOffset);
    });
    motes(cue, 'shard', 0x80ed30, { count: 3, y: 0.7, to: 0.62, rise: 0.17, delay: 0.28, size: 0.055 });
  }],
  venom_ricochet: [0.51, cue => {
    if (cue.hasSource) trail(cue, 'drop', 0xc6f15d, { height: 0.72, size: 0.2, arc: 0.92 });
    motes(cue, 'drop', 0xa7de3b, { count: 6, from: 0.04, to: 0.56, y: 0.68, rise: -0.28, size: 0.11, delay: cue.hasSource ? 0.59 : 0 });
  }],
  venom_mist: [0.87, cue => {
    motes(cue, 'mist', 0x86c580, { count: 5, from: 0.28, to: 0.78, y: 0.18, rise: 0.58, spin: 0.85, size: 0.34, opacity: 0.22 });
  }],
  venom_coating: [0.63, cue => {
    slash(cue, 0xb7df46, -0.55, { y: 0.82 });
    motes(cue, 'drop', 0xe5fa8e, { count: 6, y: 0.8, to: 0.56, rise: -0.65, lift: 0.05, size: 0.08, stretch: 2 });
  }],
  venom_evasion: [0.76, cue => {
    const large = cue.phase === 'evade';
    ripple(cue, 0x6deacf, { sides: 8, count: large ? 2 : 1, from: 0.31, to: large ? 2.3 : 0.74, width: 0.045, spin: 0.72 });
    motes(cue, 'dash', 0xb7ffdf, { count: large ? 10 : 4, from: 0.34, to: large ? 2.12 : 0.74, rise: 0.09, size: 0.12, stretch: 0.45 });
  }],
  venom_refine: [0.9, cue => {
    motes(cue, 'drop', 0xc5e966, { count: 12, from: 0.27, to: 0.75, rise: 1.82, spin: 4.8, size: 0.14 });
    ripple(cue, 0xa6bd3a, { from: 0.78, to: 0.43, y: 0.11, spin: -2.2 });
  }],
  venom_seal: [0.92, cue => {
    ripple(cue, 0xe6dc67, { sides: 4, count: 2, from: 0.52, to: 1.02, spin: 0.66, width: 0.06 });
    motes(cue, 'dash', 0xf9ef9e, { count: 4, from: 0.62, to: 0.92, rise: 0.46, size: 0.13 });
  }],
  venom_fracture: [0.58, cue => {
    ripple(cue, 0xd5eb50, { sides: 3, from: 0.95, to: 1.36, width: 0.16 });
    slash(cue, 0xeeab43, 0.95, { size: 0.98 });
    motes(cue, 'shard', 0xe3dc64, { count: 7, from: 0.16, to: 1.14, y: 0.33, rise: -0.19, size: 0.12, stretch: 1.45 });
  }],
  venom_haste: [0.54, cue => {
    ripple(cue, 0xe9ffae, { count: 3, from: 0.18, to: 0.99, y: 0.12, width: 0.055 });
    motes(cue, 'dash', 0x84f16c, { count: 7, from: 0.73, to: 0.73, y: 0.65, rise: 0.48, spin: 5.5, size: 0.13 });
  }],
  venom_spike: [0.67, cue => {
    motes(cue, 'fang', 0xc4fae3, { count: 4, from: 0.38, to: 0.64, y: 0.02, rise: 0.86, lift: 0.51, size: 0.18, stretch: 4.2 });
    ripple(cue, 0x55dbb1, { sides: 6, from: 0.33, to: 0.86, width: 0.19 });
  }],
  venom_preserve: [0.85, cue => {
    ripple(cue, 0xa4eede, { sides: 6, count: 2, y: 0.34, from: 0.92, to: 0.59, spin: -0.65, width: 0.07 });
    motes(cue, 'shard', 0xd9fff2, { count: 6, from: 0.69, to: 0.69, y: 0.46, rise: 0.35, spin: 0.43, size: 0.12, stretch: 1.9 });
  }],
  venom_rupture: [0.65, cue => {
    ripple(cue, 0xc3ff70, { count: 2, from: 0.15, to: 1.68, y: 0.21, width: 0.16 });
    motes(cue, 'fang', 0xf1fb91, { count: 12, to: 1.55, y: 0.56, rise: 0.22, size: 0.13, stretch: 2.2, pitch: 1.1 });
  }],
  venom_shell: [0.82, cue => {
    const shell = cue.mesh('shell', 0x8be657, 0.41);
    shell.position.y = 0.86;
    cue.animate(t => {
      const size = 0.8 + easeOut(t) * 0.27;
      shell.scale.set(size * 0.81, size, size * 0.81);
      shell.rotation.y = t * 1.1;
    });
    ripple(cue, 0xc9f7aa, { sides: 5, from: 0.68, to: 0.88, y: 0.13, spin: -0.7 });
  }],
  venom_omen: [0.88, cue => {
    motes(cue, 'petal', 0xe7ed86, { count: 7, from: 0.58, to: 0.92, y: 1.75, rise: -1.22, spin: -1.3, size: 0.13 });
    motes(cue, 'seed', 0x95f04f, { count: 4, from: 0.15, to: 0.4, y: 1.62, rise: -1.37, size: 0.063 });
  }],
  venom_scatter: [0.73, cue => {
    trail(cue, 'seed', 0xe4b85d, { height: 0.78, size: 0.19, arc: 1.85 + cue.strikeOffset, count: 4 });
    motes(cue, 'shard', 0xd6f550, { count: 7, from: 0.05, to: 0.63, y: 0.7, rise: 0.4, size: 0.09, delay: 0.59 });
  }],
  venom_weakening_cloud: [0.94, cue => {
    motes(cue, 'mist', 0x9dbc5d, { count: 7, from: 0.36, to: 0.91, y: 1.26, rise: -1.12, lift: 0, size: 0.32, opacity: 0.3 });
    motes(cue, 'fang', 0xe0f09a, { count: 3, from: 0.46, to: 0.54, y: 1.84, rise: -1.1, lift: 0, size: 0.11, stretch: -2.5 });
  }],
  venom_death_seed: [0.83, cue => {
    if (cue.phase === 'detonate') {
      ripple(cue, 0xdc8dff, { count: 3, from: 0.37, to: 3.4, y: 0.14, width: 0.12 });
      motes(cue, 'shard', 0xbdf855, { count: 16, from: 0.18, to: 2.75, y: 0.7, rise: 0.98, size: 0.19, stretch: 1.7 });
    } else if (cue.phase === 'blastHit') {
      motes(cue, 'shard', 0xd7adff, { count: 6, from: 0.11, to: 0.87, y: 0.62, rise: 0.63, size: 0.14 });
    } else {
      motes(cue, 'seed', 0xda87f1, { count: 1, from: 0, to: 0, y: 1.78, rise: -0.91, size: 0.28, stretch: 1.55 });
      ripple(cue, 0x8ace4a, { sides: 4, from: 0.91, to: 0.53, width: 0.15, spin: 1.8 });
    }
  }],
  venom_aura: [0.95, cue => {
    const radius = cue.phase === 'impact' ? 0.78 : 1.51;
    ripple(cue, 0x9bd7a4, { count: 3, from: 0.24, to: radius, y: 0.23, width: 0.052 });
    motes(cue, 'mist', 0xcaf5ad, { count: 4, from: 0.31, to: radius, y: 0.42, rise: 0.73, size: 0.24, opacity: 0.21 });
  }],
  venom_enduring_blade: [0.6, cue => {
    slash(cue, 0x7afbb4, -1.12, { size: 1.07 });
    if (cue.phase === 'cast') {
      ripple(cue, 0x66b58f, { sides: 7, from: 0.68, to: 0.96, spin: 0.88 });
      motes(cue, 'fang', 0xb1ffe2, { count: 3, from: 0.38, to: 0.58, rise: 1.4, spin: 0.38, size: 0.08, stretch: 5.5 });
    }
  }],
  venom_triplicate: [0.87, cue => {
    motes(cue, 'seed', 0xebfcac, { count: 3, from: 0.12, to: 1.01, y: 0.85, rise: 0.5, spin: 3.1, size: 0.21, stretch: 1.45 });
    ripple(cue, 0xc4e259, { sides: 3, count: 3, from: 0.21, to: 0.94, y: 0.16, spin: 1.35, width: 0.1 });
  }],
  venom_second_strike: [0.45, cue => {
    slash(cue, 0xf4ffad, 0.54, { size: 1.18 });
    slash(cue, 0x7dd335, 2.22, { size: 0.84, delay: 0.18, y: 0.72 });
  }]
};

function geometryFor(shape) {
  if (shape.startsWith('ring/')) {
    const [sides, width] = shape.slice(5).split('/').map(Number);
    return new THREE.RingGeometry(1 - width, 1, sides);
  }
  switch (shape) {
    case 'drop': return new THREE.SphereGeometry(1, 10, 7);
    case 'mist': return new THREE.IcosahedronGeometry(1, 2);
    case 'petal': return new THREE.SphereGeometry(1, 8, 5).scale(0.78, 0.29, 1.25);
    case 'fang': return new THREE.ConeGeometry(1, 2.6, 5);
    case 'seed': return new THREE.OctahedronGeometry(1, 0);
    case 'shard': return new THREE.TetrahedronGeometry(1, 0);
    case 'shell': return new THREE.IcosahedronGeometry(1, 1);
    case 'dash': return new THREE.BoxGeometry(1, 0.68, 1.45);
    case 'crescent': return new THREE.TorusGeometry(0.8, 0.08, 4, 24, 2.32);
  }
}

export function createPatch8PoisonEffects(scene) {
  if (!scene) return null;
  const root = new THREE.Group();
  root.name = 'patch8-poison-effects';
  scene.add(root);
  const geometries = new Map();
  const effects = [];

  function release({ group, materials }) {
    group.removeFromParent();
    for (const { material } of materials.values()) material.dispose();
  }

  function clear() {
    for (const effect of effects) release(effect);
    effects.length = 0;
  }

  return {
    play(id, target, { from, phase = 'impact', index = 0 } = {}) {
      const visual = Object.hasOwn(visuals, id) ? visuals[id] : null;
      if (!visual || !target) return;
      const [duration, build] = visual;
      if (effects.length >= MAX_EFFECTS) release(effects.shift());
      const group = new THREE.Group();
      group.name = id;
      group.position.set(target.x, target.y + 0.025, target.z);
      const source = from ? new THREE.Vector3(from.x, from.y ?? target.y, from.z).sub(group.position) : new THREE.Vector3(0, 0, -0.75);
      const motions = [];
      const materials = new Map();
      build({
        root: group, from: source, hasSource: Boolean(from), phase,
        bearing: from ? Math.atan2(source.x, source.z) : target.angle ?? 0,
        strikeOffset: (index % 3 - 1) * 0.27,
        animate: motion => motions.push(motion),
        mesh(shape, color, opacity = 0.9) {
          if (!geometries.has(shape)) geometries.set(shape, geometryFor(shape));
          const wireframe = shape === 'shell';
          const key = `${color}/${opacity}/${wireframe}`;
          if (!materials.has(key)) {
            const material = new THREE.MeshBasicMaterial({ color, opacity, wireframe, transparent: true,
              toneMapped: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
            materials.set(key, { material, opacity });
          }
          const mesh = new THREE.Mesh(geometries.get(shape), materials.get(key).material);
          group.add(mesh);
          return mesh;
        }
      });
      for (const motion of motions) motion(0);
      const age = -Math.min(index, 4) * 0.05;
      group.visible = age === 0;
      root.add(group);
      effects.push({ group, materials, motions, duration, age });
    },
    update(dt) {
      for (let index = effects.length - 1; index >= 0; index--) {
        const effect = effects[index];
        effect.age += dt;
        if (effect.age >= effect.duration) {
          release(effect);
          effects.splice(index, 1);
          continue;
        }
        effect.group.visible = effect.age >= 0;
        if (!effect.group.visible) continue;
        const progress = effect.age / effect.duration;
        const fade = Math.min(1, (1 - progress) / 0.35);
        for (const { material, opacity } of effect.materials.values()) material.opacity = opacity * fade;
        for (const motion of effect.motions) motion(progress);
      }
    },
    clear,
    dispose() {
      clear();
      root.removeFromParent();
      for (const geometry of geometries.values()) geometry.dispose();
      geometries.clear();
    }
  };
}
