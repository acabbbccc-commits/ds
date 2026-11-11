import { installMethodLayer } from './src/core/method-layers.js';
export const BOSS_CONFIG = Object.freeze({
  name: '蝕みの魔女 セレーネ',
  hp: 1500,
  defense: 85,
  souls: 12000,
  keepAway: 5.8,
  warpDistance: 10,
  projectileLimit: 240,
  effectLimit: 220
});
export const ERIS_CONFIG = Object.freeze({
  ...BOSS_CONFIG,
  name: '争いの女神 エリス',
  hp: 1500
});
export const BOSS_PATTERNS = Object.freeze([
  {
    id: 'astral',
    name: '星屑の五連奏',
    color: 12223487,
    shape: 'star',
    windup: 1,
    duration: 3.8,
    ar: 330,
    parryable: false,
    description: '紫の星弾を5回、3方向へ連射'
  },
  {
    id: 'lotus',
    name: '紅蓮の九花',
    color: 16741166,
    shape: 'flame',
    windup: 1.15,
    duration: 4.1,
    ar: 370,
    parryable: false,
    description: '橙の花弁弾を3回、9方向へ放射'
  },
  {
    id: 'frost',
    name: '氷晶の機関砲',
    color: 6744831,
    shape: 'needle',
    windup: 1.1,
    duration: 4.2,
    ar: 300,
    parryable: false,
    description: '水色の氷槍を5回、7方向へ斉射'
  },
  {
    id: 'thunder',
    name: '雷獄の星座',
    color: 16770154,
    shape: 'lightning',
    windup: 1.1,
    duration: 4.6,
    ar: 440,
    parryable: false,
    description: '黄色い予告紋に時間差で雷柱が落下'
  },
  {
    id: 'eclipse',
    name: '黒月の三重輪',
    color: 9597439,
    shape: 'ring',
    windup: 1.2,
    duration: 4.5,
    ar: 350,
    parryable: false,
    description: '黒紫の環状弾幕が3回、全方向へ拡大'
  },
  {
    id: 'spiral',
    name: '翠嵐の二重螺旋',
    color: 6029248,
    shape: 'crystal',
    windup: 1,
    duration: 4.8,
    ar: 285,
    parryable: false,
    description: '翠の結晶弾を回転する2本の螺旋で連射'
  },
  {
    id: 'prism',
    name: '六門の虹光',
    color: 16755182,
    shape: 'prism',
    windup: 1.3,
    duration: 4.6,
    ar: 360,
    parryable: false,
    description: '六つの外周魔法門から虹色の光条を4連射'
  },
  {
    id: 'scythe',
    name: '月華の魔鎌',
    color: 16745931,
    shape: 'crescent',
    windup: 1.05,
    active: 0.32,
    recovery: 2.7,
    ar: 470,
    parryable: true,
    description: '接近 → 桃色の三日月で横薙ぎ。パリィ可能'
  },
  {
    id: 'lance',
    name: '金環の魔槍',
    color: 16763746,
    shape: 'lance',
    windup: 0.95,
    active: 0.24,
    recovery: 2.9,
    ar: 500,
    parryable: true,
    description: '接近 → 黄金のルーン槍で刺突。パリィ可能'
  },
  {
    id: 'hammer',
    name: '重星の魔槌',
    color: 14319359,
    shape: 'hammer',
    windup: 1.3,
    active: 0.3,
    recovery: 3.1,
    ar: 540,
    parryable: true,
    description: '接近 → 紫紅の重力槌を振り下ろす。パリィ可能'
  }
].map(pattern => Object.freeze(pattern)));
export function createBossAttackSchedule(random = Math.random) {
  let rangedGroups = 0, pending = [], previous = -1;
  const pick = count => Math.min(count - 1, Math.floor(random() * count));
  const choose = (start, count, excluded) => {
    const candidates = Array.from({ length: count }, (_, i) => start + i).filter(index => index !== excluded);
    return candidates[pick(candidates.length)];
  };
  return {
    next(phase) {
      if (pending.length) {
        const attack = pending.shift();
        previous = attack.index;
        return attack;
      }
      const melee = rangedGroups === 2;
      rangedGroups = melee ? 0 : rangedGroups + 1;
      const first = choose(melee ? 7 : 0, melee ? 3 : 7, previous);
      previous = first;
      if (phase !== 2) return { index: first, followUp: false, chainNext: false };
      const other = choose(melee ? 7 : 0, melee ? 3 : 7, first);
      pending.push({ index: other, followUp: true, chainNext: false });
      return { index: first, followUp: false, chainNext: true };
    },
    cancelCombo() { pending = []; }
  };
}
export function createErisAttackSchedule(random = Math.random) {
  let group = 0, pending = [], previous = -1;
  const choose = indices => {
    const candidates = indices.filter(index => index !== previous);
    const index = candidates[Math.min(candidates.length - 1, Math.floor(random() * candidates.length))];
    previous = index;
    return index;
  };
  return {
    next() {
      if (!pending.length) {
        const melee = group === 2;
        group = melee ? 0 : group + 1;
        if (!melee) pending.push({ index: choose([3, 6]), followUp: false, chainNext: true });
        const pool = melee ? [7, 8, 9] : [0, 1, 2, 4, 5];
        pending.push({ index: choose(pool), followUp: false, chainNext: true });
        pending.push({ index: choose(pool), followUp: true, chainNext: false });
      }
      const attack = pending.shift();
      previous = attack.index;
      return attack;
    },
    cancelCombo() { pending = []; }
  };
}
const RANGED_VOLLEY_SPANS = [1.56, 1.46, 1.36, 1.83, 1.52, 2.755, 1.44];
const MELEE_APPROACH_SPEED = 4.2;
const MELEE_APPROACH_GAP = 1.9;
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const bearing = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const delta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const ease = value => {
  const x = clamp(value, 0, 1);
  return x * x * (3 - 2 * x);
};

export function sweptDistance(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const length = dx * dx + dz * dz;
  const t = length ? clamp(((px - ax) * dx + (pz - az) * dz) / length, 0, 1) : 0;
  return Math.hypot(px - ax - dx * t, pz - az - dz * t);
}

function disposeTree(root) {
  if (!root) {
    return;
  }
  root.removeFromParent();
  const geometries = new Set();
  const materials = new Set();
  root.traverse(object => {
    if (object.geometry) {
      geometries.add(object.geometry);
    }
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (material) {
        materials.add(material);
      }
    }
  });
  geometries.forEach(geometry => geometry.dispose());
  materials.forEach(material => material.dispose());
}

export function createWitchModel({THREE, palette = {}}) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const cloth = new THREE.MeshStandardMaterial({
    color: palette.cloth ?? 2365235,
    roughness: 0.8,
    metalness: 0.12
  });
  const velvet = new THREE.MeshStandardMaterial({
    color: palette.velvet ?? 5846621,
    roughness: 0.75
  });
  const gold = new THREE.MeshStandardMaterial({
    color: palette.gold ?? 13215593,
    metalness: 0.8,
    roughness: 0.3
  });
  const skin = new THREE.MeshStandardMaterial({
    color: palette.skin ?? 12694732,
    roughness: 0.8
  });
  const hair = new THREE.MeshStandardMaterial({
    color: palette.hair ?? 14275049,
    roughness: 0.75
  });
  const magic = new THREE.MeshBasicMaterial({
    color: palette.magic ?? 12884991,
    toneMapped: false
  });
  const mesh = (parent, geometry, material, x, y, z, scale) => {
    const object = new THREE.Mesh(geometry, material);
    object.position.set(x, y, z);
    if (scale) {
      object.scale.set(...scale);
    }
    object.castShadow = !material.isMeshBasicMaterial;
    parent.add(object);
    return object;
  };
  const robe = mesh(body, new THREE.LatheGeometry([
    new THREE.Vector2(0.7, 0.12),
    new THREE.Vector2(0.62, 0.32),
    new THREE.Vector2(0.45, 0.8),
    new THREE.Vector2(0.28, 1.2),
    new THREE.Vector2(0.33, 1.65),
    new THREE.Vector2(0.16, 1.82)
  ], 18), cloth, 0, 0, 0);
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8;
    const trim = mesh(body, new THREE.CylinderGeometry(0.012, 0.025, 1, 5), i % 2 ? gold : velvet, Math.sin(a) * 0.45, 0.66, Math.cos(a) * 0.45);
    trim.rotation.z = -Math.sin(a) * 0.32;
    trim.rotation.x = Math.cos(a) * 0.32;
  }
  mesh(body, new THREE.TorusGeometry(0.29, 0.035, 5, 24), gold, 0, 1.24, 0).rotation.x = Math.PI / 2;
  mesh(body, new THREE.IcosahedronGeometry(0.13, 0), magic, 0, 1.55, 0.29, [0.65, 1, 0.4]);
  const head = new THREE.Group();
  head.position.y = 1.96;
  body.add(head);
  mesh(head, new THREE.SphereGeometry(0.23, 14, 10), skin, 0, 0, 0, [0.83, 1.1, 0.84]);
  for (let i = 0; i < 7; i++) {
    const a = (i / 6 - 0.5) * Math.PI * 1.4;
    const lock = mesh(head, new THREE.ConeGeometry(0.095, 0.82, 6), hair, Math.sin(a) * 0.19, -0.22, -Math.cos(a) * 0.16);
    lock.rotation.z = Math.PI + Math.sin(a) * 0.1;
  }
  for (const x of [-0.075, 0.075]) {
    mesh(head, new THREE.SphereGeometry(0.026, 7, 5), magic, x, 0.025, 0.174, [1.3, 0.55, 0.6]);
  }
  const hat = new THREE.Group();
  hat.position.y = 0.2;
  hat.rotation.z = -0.12;
  head.add(hat);
  mesh(hat, new THREE.CylinderGeometry(0.73, 0.73, 0.055, 28), cloth, 0, 0, 0, [1, 1, 0.83]);
  mesh(hat, new THREE.TorusGeometry(0.72, 0.016, 4, 32), gold, 0, -0.005, 0, [1, 0.83, 1]).rotation.x = Math.PI / 2;
  mesh(hat, new THREE.ConeGeometry(0.42, 0.98, 16), cloth, -0.04, 0.49, 0).rotation.z = 0.15;
  mesh(hat, new THREE.ConeGeometry(0.12, 0.42, 12), velvet, -0.19, 1, 0).rotation.z = 0.65;
  mesh(hat, new THREE.CylinderGeometry(0.375, 0.42, 0.12, 16), velvet, -0.01, 0.08, 0);
  mesh(hat, new THREE.OctahedronGeometry(0.1), magic, 0, 0.12, 0.39);
  const arms = [];
  const elbows = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.31, 1.63, 0);
    body.add(arm);
    arms.push(arm);
    mesh(arm, new THREE.CylinderGeometry(0.115, 0.235, 0.65, 10), velvet, side * 0.08, -0.26, 0.07).rotation.z = side * 0.35;
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.3, 0);arm.add(elbow);elbows.push(elbow);
    mesh(elbow, new THREE.SphereGeometry(0.085, 8, 6), skin, side * 0.19, -0.25, 0.13);
  }
  const staff = new THREE.Group();
  staff.position.set(-0.59, 0.25, 0.15);
  body.add(staff);
  mesh(staff, new THREE.CylinderGeometry(0.025, 0.035, 2.05, 8), gold, 0, 0.88, 0);
  const crown = mesh(staff, new THREE.TorusGeometry(0.22, 0.026, 6, 24), gold, 0, 2.02, 0);
  const gem = mesh(staff, new THREE.OctahedronGeometry(0.13), magic, 0, 2.02, 0, [0.8, 1.55, 0.8]);
  const orbit = new THREE.Group();
  root.add(orbit);
  for (let i = 0; i < 3; i++) {
    const book = new THREE.Group();
    const a = i * TAU / 3;
    book.position.set(Math.sin(a) * 1, 1.2, Math.cos(a) * 1);
    book.rotation.set(0.25, -a, -0.3);
    mesh(book, new THREE.BoxGeometry(0.26, 0.035, 0.33), velvet, 0, 0.04, 0);
    mesh(book, new THREE.BoxGeometry(0.23, 0.055, 0.29), hair, 0, 0, 0);
    mesh(book, new THREE.BoxGeometry(0.26, 0.035, 0.33), gold, 0, -0.04, 0);
    orbit.add(book);
  }
  root.userData.parryRig = { lArm: arms[1], lElbow: elbows[1], spine: body };
  root.userData.update = (clock, actor, state) => {
    const casting = state.stage === 'cast';
    const broken = ['parried', 'victim', 'dead'].includes(actor.state);
    body.position.y = 0.12 + Math.sin(clock * 2.4) * 0.075;
    body.rotation.z = broken ? Math.sin(actor.time * 9) * 0.13 : Math.sin(clock * 1.6) * 0.025;
    body.rotation.x = actor.state === 'dead' ? -ease(actor.time / 1.2) * 1.4 : broken ? -0.22 : 0;
    robe.rotation.y = Math.sin(clock * 0.6) * 0.06;
    orbit.rotation.y = clock * 0.6;
    orbit.visible = !broken;
    arms[1].rotation.x = casting ? -0.95 + Math.sin(clock * 5) * 0.12 : -0.1;
    arms[0].rotation.z = casting ? -0.2 : 0;
    staff.rotation.x = actor.state === 'attack' ? -ease(actor.time / actor.data.windup) * 0.65 : -0.06;
    gem.rotation.y = clock * 2.5;
    crown.rotation.z = Math.sin(clock * 2) * 0.2;
  };
  const kneelingLegs = new THREE.Group();
  kneelingLegs.visible = false;
  root.add(kneelingLegs);
  for (const side of [-1, 1]) {
    mesh(kneelingLegs, new THREE.SphereGeometry(0.17, 10, 8), velvet, side * 0.22, 0.19, 0.48, [1, 1, 1.25]);
    mesh(kneelingLegs, new THREE.CylinderGeometry(0.12, 0.14, 0.56, 10), cloth, side * 0.22, 0.13, 0.2).rotation.x = Math.PI / 2;
    mesh(kneelingLegs, new THREE.SphereGeometry(0.14, 10, 8), cloth, side * 0.22, 0.1, -0.13, [1, 0.65, 1.6]);
  }
  root.userData.updateCutscene = (clock, speaking, kneel) => {
    root.userData.update(clock, {state: 'idle', time: 0}, {stage: 'idle'});
    body.position.y = -0.55 * kneel + Math.sin(clock * 2.1) * 0.009;
    body.rotation.x = 0.16 * kneel;
    body.rotation.z = 0;
    robe.position.y = 0.55 * kneel;
    robe.scale.set(1 - 0.2 * kneel, 1 - 0.45 * kneel, 1 - 0.2 * kneel);
    kneelingLegs.visible = kneel > 0;
    kneelingLegs.scale.y = kneel;
    staff.position.y = 0.25 + 0.55 * kneel;
    head.rotation.x = speaking ? Math.sin(clock * 3.2) * 0.035 : 0;
    arms[1].rotation.x = -0.1 - 0.35 * kneel - (speaking ? Math.sin(clock * 2.8) * 0.07 : 0);
    orbit.position.y = -0.45 * kneel;
  };
  return root;
}

export class MagicEffects {
  constructor(THREE, scene) {
    this.T = THREE;
    this.root = new THREE.Group();
    this.root.name = 'boss-magic';
    scene.add(this.root);
    this.fleeting = [];
    this.materials = new Map();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const context = canvas.getContext('2d');
    const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, '#fff');
    gradient.addColorStop(0.18, '#fffe');
    gradient.addColorStop(0.45, '#fff5');
    gradient.addColorStop(1, '#fff0');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
    this.texture = new THREE.CanvasTexture(canvas);
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI / 5;
      const r = i % 2 ? 0.45 : 1;
      if (!i) {
        star.moveTo(Math.sin(a) * r, Math.cos(a) * r);
      } else {
        star.lineTo(Math.sin(a) * r, Math.cos(a) * r);
      }
    }
    star.closePath();
    this.geometries = {
      star: new THREE.ShapeGeometry(star),
      flame: new THREE.SphereGeometry(1, 8, 6),
      needle: new THREE.ConeGeometry(1, 2, 5),
      ring: new THREE.TorusGeometry(0.8, 0.19, 5, 14),
      crystal: new THREE.OctahedronGeometry(1),
      prism: new THREE.BoxGeometry(0.7, 0.7, 3.5),
      circle: new THREE.TorusGeometry(1, 0.018, 4, 64),
      beam: new THREE.CylinderGeometry(1, 1, 1, 7),
      hammer: new THREE.BoxGeometry(1, 1, 1),
      lance: new THREE.ConeGeometry(0.13, 2.9, 6),
      crescent: new THREE.TorusGeometry(2.2, 0.13, 5, 48, Math.PI * 0.85)
    };
  }
  material(color, glow = false, opacity = 1) {
    const key = `${ color }/${ glow }/${ opacity }`;
    if (!this.materials.has(key)) {
      const T = this.T;
      const options = {
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        toneMapped: false,
        blending: T.AdditiveBlending
      };
      this.materials.set(key, glow ? new T.SpriteMaterial({
        ...options,
        map: this.texture
      }) : new T.MeshBasicMaterial({
        ...options,
        side: T.DoubleSide
      }));
    }
    return this.materials.get(key);
  }
  mesh(shape, color) {
    return new this.T.Mesh(this.geometries[shape], this.material(color));
  }
  glow(parent, color, size) {
    const sprite = new this.T.Sprite(this.material(color, true, 0.65));
    sprite.scale.setScalar(size);
    parent.add(sprite);
    return sprite;
  }
  bolt(pattern, color = pattern.color) {
    const group = new this.T.Group();
    const shape = pattern.shape === 'lightning' ? 'star' : pattern.shape;
    const core = this.mesh(shape, color);
    group.add(core);
    if (shape === 'needle') {
      core.scale.set(0.12, 0.48, 0.12);
      core.rotation.x = Math.PI / 2;
    } else if (shape === 'prism') {
      core.scale.setScalar(0.15);
    } else if (shape === 'flame') {
      core.scale.set(0.18, 0.16, 0.36);
    } else {
      core.scale.setScalar(shape === 'ring' ? 0.24 : 0.2);
    }
    const tail = new this.T.Mesh(this.geometries.beam, this.material(color, false, 0.3));
    tail.rotation.x = Math.PI / 2;
    tail.position.z = -0.48;
    tail.scale.set(shape === 'flame' ? 0.07 : 0.025, shape === 'prism' ? 1.2 : 0.7, 0.025);
    group.add(tail);
    this.glow(group, color, shape === 'needle' ? 0.7 : 1);
    this.root.add(group);
    return group;
  }
  effect(group, life, update) {
    if (this.fleeting.length >= BOSS_CONFIG.effectLimit) {
      this.fleeting.shift().group.removeFromParent();
    }
    this.root.add(group);
    this.fleeting.push({
      group,
      life,
      max: life,
      update
    });
    return group;
  }
  ring(x, y, z, color, size = 1, life = 0.65, horizontal = true) {
    const ring = this.mesh('circle', color);
    ring.position.set(x, y, z);
    if (horizontal) {
      ring.rotation.x = -Math.PI / 2;
    }
    return this.effect(ring, life, progress => {
      ring.scale.setScalar(size * (0.35 + progress * 1.8));
      ring.visible = progress < 0.94;
    });
  }
  burst(x, y, z, color, count = 12, radius = 1.5) {
    const group = new this.T.Group();
    group.position.set(x, y, z);
    for (let i = 0; i < count; i++) {
      const shard = this.mesh('crystal', color);
      const a = i * 2.39996;
      shard.userData.direction = new this.T.Vector3(Math.cos(a), i % 5 * 0.27 - 0.25, Math.sin(a));
      group.add(shard);
    }
    this.glow(group, color, radius * 2);
    return this.effect(group, 0.65, progress => {
      for (const shard of group.children) {
        if (shard.isMesh) {
          shard.position.copy(shard.userData.direction).multiplyScalar(radius * progress);
          shard.scale.setScalar(0.1 * (1 - progress));
          shard.rotation.y = progress * 8;
        }
      }
      group.children.at(-1).scale.setScalar(radius * 2 * (1 - progress));
    });
  }
  portal(x, z, color, size = 1) {
    this.ring(x, 1.1, z, color, size, 0.9, false);
    this.ring(x, 0.08, z, color, size, 0.9);
    this.burst(x, 1.2, z, color, 14, size * 1.4);
  }
  castGlyph(pattern, actor) {
    const group = new this.T.Group();
    group.position.set(actor.x, 1.6, actor.z);
    group.rotation.y = actor.angle;
    const circle = this.mesh('circle', pattern.color);
    circle.scale.setScalar(1.25);
    group.add(circle);
    const inner = this.mesh('circle', pattern.color);
    inner.scale.setScalar(0.78);
    group.add(inner);
    const shape = pattern.shape === 'lightning' ? 'crystal' : pattern.shape;
    const count = 5 + BOSS_PATTERNS.indexOf(pattern) % 5;
    for (let i = 0; i < count; i++) {
      const symbol = this.mesh(shape, pattern.color);
      const a = i * TAU / count;
      symbol.position.set(Math.sin(a) * 1.05, Math.cos(a) * 1.05, 0);
      symbol.scale.setScalar(shape === 'needle' ? 0.14 : 0.12);
      symbol.rotation.z = -a;
      group.add(symbol);
    }
    this.glow(group, pattern.color, 2.7);
    this.effect(group, 0.85, progress => {
      group.rotation.z = progress * 0.75;
      group.scale.setScalar((0.4 + ease(progress * 3) * 0.6) * (1 - ease((progress - 0.65) / 0.35)));
    });
  }
  telegraph(x, z, color, radius = 1.15) {
    const group = new this.T.Group();
    group.position.set(x, 0.045, z);
    const ring = this.mesh('circle', color);
    ring.rotation.x = -Math.PI / 2;
    ring.scale.setScalar(radius);
    group.add(ring);
    const inner = this.mesh('circle', color);
    inner.rotation.x = -Math.PI / 2;
    inner.scale.setScalar(radius * 0.55);
    group.add(inner);
    for (let i = 0; i < 4; i++) {
      const bar = this.mesh('hammer', color);
      bar.scale.set(radius * 2, 0.018, 0.025);
      bar.rotation.y = i * Math.PI / 4;
      group.add(bar);
    }
    this.root.add(group);
    return group;
  }
  lightning(x, z, color) {
    const group = new this.T.Group();
    group.position.set(x, 0, z);
    for (let i = 0; i < 10; i++) {
      const segment = this.mesh('beam', color);
      const a = (i % 2 ? -1 : 1) * 0.18;
      segment.position.set(a, 0.35 + i * 0.65, 0);
      segment.scale.set(0.045, 0.85, 0.045);
      segment.rotation.z = a * 3;
      group.add(segment);
    }
    this.glow(group, color, 4).position.y = 0.8;
    this.effect(group, 0.28, progress => group.scale.set(1 - progress * 0.5, 1, 1 - progress * 0.5));
    this.ring(x, 0.08, z, color, 1.1);
    this.burst(x, 0.25, z, color, 12, 1.6);
  }
  melee(pattern, actor) {
    const group = new this.T.Group();
    this.root.add(group);
    const core = this.mesh(pattern.shape, pattern.color);
    group.add(core);
    const glow = this.glow(group, pattern.color, 3);
    return {
      group,
      core,
      glow
    };
  }
  update(dt) {
    for (let i = this.fleeting.length - 1; i >= 0; i--) {
      const effect = this.fleeting[i];
      effect.life -= dt;
      if (effect.life <= 0) {
        effect.group.removeFromParent();
        this.fleeting.splice(i, 1);
      } else {
        effect.update(1 - effect.life / effect.max);
      }
    }
  }
  clear() {
    this.root.clear();
    this.fleeting.length = 0;
  }
  dispose() {
    this.clear();
    this.root.removeFromParent();
    Object.values(this.geometries).forEach(geometry => geometry.dispose());
    this.materials.forEach(material => material.dispose());
    this.texture.dispose();
  }
}
export async function installBoss(app = globalThis.window?.__ember, options = {}) {
  if (!app?.world || !app.scene || !app.start) {
    throw new Error('boss.js requires the Vite game.html development session. Start it with node boss.js.');
  }
  if (app.boss) {
    return app.boss;
  }
  const THREE = options.THREE || await import('three');
  const {actor} = await import('./src/combat/world.js');
  const {basicMoveId} = await import('./src/data/weapons.js');
  const {createWitch2Model} = await import('./models/witch2.js');
  const {world, scene, hud} = app;
  const doc = options.document || document;
  const waveStartButton = doc.querySelector('[data-wave-difficulty="easy"]');
  if (!waveStartButton) {
    throw new Error('The easy wave start button was not found.');
  }
  const originals = [];
  let requested = null;
  let config = BOSS_CONFIG;
  let session = false;
  let boss = null;
  let state = null;
  let model = null;
  let arena = null;
  let weaponEffect = null;
  let modelFactory = options.modelFactory || null;
  let repeated = null;
  let projectiles = [];
  let hazards = [];
  let persistentCasts = [];
  let lastPlayer = null;
  let serial = 0;
  const fx = new MagicEffects(THREE, scene.scene);
  const initialBackground = scene.scene.background?.clone();
  const initialFog = scene.scene.fog?.clone();
  const wrap = (target, name, implementation) => {
    originals.push(installMethodLayer(target, name, next => function (...args) {
      return implementation.call(this, next.bind(this), ...args);
    }));
  };
  const element = (tag, text, className) => {
    const node = doc.createElement(tag);
    if (text) {
      node.textContent = text;
    }
    if (className) {
      node.className = className;
    }
    return node;
  };
  const button = element('button');
  button.type = 'button';
  button.id = 'boss-mode-button';
  button.className = 'primary';
  button.append(element('span', '✧', 'boss-button-star'), element('span', 'ラスボスモード'));
  button.lastChild.append(element('small', '蝕みの魔女 · HP 1,500'));
  const erisButton = element('button');
  erisButton.type = 'button';
  erisButton.id = 'boss2-mode-button';
  erisButton.className = 'primary';
  erisButton.append(element('span', '✧', 'boss-button-star'), element('span', 'ラスボス2モード'));
  erisButton.lastChild.append(element('small', '争いの女神 エリス · HP 1,500'));
  const erisIntro = element('p', '初期から蝕み。弾速は蝕み時のセレーネと同じ。近接速度2倍、攻撃力はセレーネと同じ。HP750以下で近接速度4倍・攻撃力2倍。遠距離2連続の前に星座か虹光を展開し、弾発生時間4倍で他の攻撃中も継続。');
  erisIntro.id = 'boss2-mode-description';
  erisButton.setAttribute('aria-describedby', erisIntro.id);
  const intro = element('p', '魔法弾幕をローリング／ガードで突破。魔女が接近したらパリィと反撃。');
  intro.id = 'boss-mode-description';
  button.setAttribute('aria-describedby', intro.id);
  const launchPanel = element('section');
  launchPanel.id = 'boss-launch';
  launchPanel.append(button, intro, erisButton, erisIntro);
  const details = element('details');
  const summary = element('summary', '10種の攻撃・操作とテスト方法');
  details.append(summary);
  details.append(element('p', 'WASD 移動 / Space＋方向で回避 / Q ガード / R パリィ / J・K 攻撃 / Tab ロック / Esc ポーズ。魔法射撃7種はパリィ不可。近接3種は全てパリィ可能。ガードは飛来方向へ盾を向けてください。'));
  details.append(element('p', '戦闘ルール：最大ST140・対象武器のST調整・ST20%以下で3秒スタン。STを残して回避し、接近攻撃の後の長い隙かパリィ後の致命を狙ってください。通常はランダムな遠距離2回→近接1回。HP50%以下の蝕みでは、異なる遠距離2種の連続攻撃を2セット→異なる近接2種で2連撃。同じ攻撃はセットの境界でも連続しません。連撃の間隔が短くなり、弾速も上がります。近接の1発目をパリィすると2発目を中断できます。'));
  const list = element('ol');
  for (const pattern of BOSS_PATTERNS) {
    list.append(element('li', `${ pattern.name } — ${ pattern.description }`));
  }
  details.append(list);
  details.append(element('p', '個別テスト：ブラウザコンソールで __emberBoss.repeatPattern(0〜9)。解除は repeatPattern(null)。forcePattern(0〜9)で即時切替。'));
  launchPanel.append(details);
  doc.querySelector('.start-buttons').after(launchPanel);
  const navigationNodes = [button, erisButton, summary];
  app.enemyPreview?.buttons.push(...navigationNodes);
  const bossHud = element('section');
  bossHud.id = 'boss-hud';
  bossHud.hidden = true;
  const hudTop = element('div', null, 'boss-hud-heading');
  const name = element('strong', BOSS_CONFIG.name);
  const phase = element('span', 'PHASE I');
  hudTop.append(name, phase);
  const health = element('div', null, 'boss-health');
  const fill = element('i');
  health.append(fill);
  health.setAttribute('role', 'progressbar');
  health.setAttribute('aria-label', `${ BOSS_CONFIG.name } HP`);
  health.setAttribute('aria-valuemin', '0');
  health.setAttribute('aria-valuemax', String(BOSS_CONFIG.hp));
  const hudBottom = element('div', null, 'boss-hud-bottom');
  const cue = element('span');
  const hpNumber = element('span');
  hudBottom.append(cue, hpNumber);
  bossHud.append(hudTop, health, hudBottom);
  doc.getElementById('hud').append(bossHud);
  const style = element('style');
  style.id = 'boss-style';
  style.textContent = `
    #boss-launch{margin:12px 0 16px}#boss-mode-button{width:100%;min-height:66px;display:flex;align-items:center;gap:15px;border:1px solid #c498e5;background:linear-gradient(105deg,#382747,#191b2b);color:#f5ddff;box-shadow:inset 0 0 24px #a56cce16;text-align:left;padding:12px 18px}
    #boss-mode-button:hover,#boss-mode-button:focus-visible{background:linear-gradient(105deg,#624078,#2d284a);outline:2px solid #dab0ff;outline-offset:3px}#boss-mode-button small{display:block;letter-spacing:.7px;margin-top:5px;color:#c5a6d9;font-size:10px}.boss-button-star{font-size:29px;color:#e1b5ff}
    #boss-launch>p{font-size:10px;color:#bca3c9;line-height:1.7;margin:8px 0}#boss-launch details{font-size:10px;line-height:1.8;color:#b7afc6;max-width:500px}#boss-launch summary{cursor:pointer;color:#d1b3e3}#boss-launch details p{margin:9px 0}#boss-launch ol{padding-left:20px}
    #boss-hud{position:absolute;bottom:81px;left:50%;transform:translateX(-50%);width:min(700px,70vw);color:#f0dff6;text-shadow:0 2px 5px #000;font-size:12px;pointer-events:none}#boss-hud[hidden]{display:none}.boss-hud-heading,.boss-hud-bottom{display:flex;justify-content:space-between;align-items:center;gap:12px}.boss-hud-heading strong{font-weight:500;letter-spacing:2px;font-size:17px}.boss-hud-heading>span{font-size:9px;letter-spacing:2px;color:#cea3e2}.boss-health{height:12px;margin:9px 0 7px;background:#090a12d9;border:1px solid #bb8cba77;padding:2px;box-shadow:0 3px 20px #0008}.boss-health i{display:block;height:100%;transform-origin:left;background:linear-gradient(90deg,#522667,#bd5494,#efb4d9);box-shadow:0 0 12px #de75e855}.boss-hud-bottom{font-size:10px;color:#d2bbde}.boss-hud-bottom>span:last-child{font-variant-numeric:tabular-nums;white-space:nowrap}#boss-hud[data-opening=true] .boss-health{border-color:#ffe7a2;box-shadow:0 0 17px #ffd37844}body.boss-battle .arena-caption{color:#d9b9e9}body.boss-battle #enemy-labels .enemy-health{display:none}
    @media(max-width:700px){#boss-hud{bottom:108px;width:90vw}.boss-hud-heading strong{font-size:14px}.boss-hud-bottom{font-size:9px}#boss-launch details{max-width:90vw}}
  `;
  style.textContent = style.textContent.replaceAll('#boss-mode-button', ':is(#boss-mode-button,#boss2-mode-button)');
  doc.head.append(style);
  function clearThreats() {
    for (const cast of persistentCasts) {
      for (const portal of cast.portalPoints || []) portal.mesh?.removeFromParent();
    }
    persistentCasts = [];
    for (const projectile of projectiles) {
      projectile.mesh.removeFromParent();
    }
    projectiles = [];
    for (const hazard of hazards) {
      hazard.mesh.removeFromParent();
    }
    hazards = [];
    for (const portal of state?.portalPoints || []) {
      portal.mesh?.removeFromParent();
    }
    if (state) {
      state.portalPoints = null;
    }
    weaponEffect?.group.removeFromParent();
    weaponEffect = null;
  }
  function teardownBattle() {
    clearThreats();
    fx.clear();
    disposeTree(model);
    model = null;
    disposeTree(arena);
    arena = null;
    boss = null;
    state = null;
    world.bossMode = false;
    bossHud.hidden = true;
    doc.body.classList.remove('boss-battle');
    if (initialBackground) {
      scene.scene.background = initialBackground.clone();
    }
    if (initialFog) {
      scene.scene.fog = initialFog.clone();
    }
  }
  function buildModel() {
    const factory = modelFactory || (config === ERIS_CONFIG ? createWitch2Model : createWitchModel);
    const replacement = factory({
      THREE,
      actor: boss
    });
    if (!replacement?.isObject3D) {
      throw new TypeError('The boss model factory must return a THREE.Object3D.');
    }
    disposeTree(model);
    model = replacement;
    model.name = config === ERIS_CONFIG ? 'eris-witch2-model' : 'selene-replaceable-model';
    model.userData.displayName = config.name;
    scene.scene.add(model);
  }
  function makeArena() {
    arena = new THREE.Group();
    arena.name = 'selene-arena';
    const material = new THREE.MeshBasicMaterial({
      color: 9463726,
      transparent: true,
      opacity: 0.43,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    for (const radius of [10.7, 10.9]) {
      const circle = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.025, 4, 128), material);
      circle.rotation.x = -Math.PI / 2;
      circle.position.y = 0.025;
      arena.add(circle);
    }
    for (let i = 0; i < 16; i++) {
      const rune = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), material);
      const angle = i * TAU / 16;
      rune.position.set(Math.sin(angle) * 10.8, 0.25, Math.cos(angle) * 10.8);
      rune.scale.y = 2;
      arena.add(rune);
    }
    scene.scene.add(arena);
    scene.scene.background = new THREE.Color(1512226);
    scene.scene.fog = new THREE.FogExp2(2169133, 0.019);
  }
  function spawn() {
    boss = actor('hollow', 0, -5.8, {
      hp: config.hp,
      maxHp: config.hp,
      defense: config.defense,
      poise: 9999,
      maxPoise: 9999,
      hasShield: false,
      canRiposte: true,
      soulReward: config.souls,
      isFinalBoss: true,
      bossName: config.name,
      brain: Infinity
    });
    world.enemies = [boss];
    world.projectiles = [];
    world.wave = 7;
    world.wavePending = false;
    world.blackKnightMode = world.knightCatalogMode = false;
    world.enemyDrill = world.knightDrill = null;
    world.bossMode = true;
    world.player.x = 0;
    world.player.z = 4.5;
    world.player.angle = Math.PI;
    world.lock = boss;
    boss.angle = bearing(boss, world.player);
    state = {
      stage: 'intro',
      time: 0,
      duration: 1.7,
      pattern: null,
      cursor: 0,
      schedule: config === ERIS_CONFIG ? createErisAttackSchedule() : createBossAttackSchedule(),
      chainNext: false,
      followUp: false,
      fired: 0,
      warpCooldown: 0,
      warpUntil: 0,
      hurtUntil: 0,
      phase: config === ERIS_CONFIG ? 2 : 1,
      parried: false,
      history: [],
      phaseAnnounced: false
    };
    lastPlayer = {
      x: world.player.x,
      z: world.player.z
    };
    buildModel();
    makeArena();
    fx.portal(boss.x, boss.z, 12223487, 1.4);
    doc.body.classList.add('boss-battle');
    name.textContent = config.name;
    health.setAttribute('aria-label', `${config.name} HP`);
    health.setAttribute('aria-valuemax', String(config.hp));
    world.say(`${config.name} — 弾幕をしのぎ、接近を待て`);
  }
  function launch(mode) {
    requested = mode;
    try {
      waveStartButton.click();
    } finally {
      requested = null;
    }
  }
  button.onclick = () => launch('selene');
  erisButton.onclick = () => launch('eris');
  wrap(world, 'reset', (original, settings = world.options) => {
    const next = !!requested || session && app.mode !== 'title' && settings.mode === 'wave';
    teardownBattle();
    if (requested) config = requested === 'eris' ? ERIS_CONFIG : BOSS_CONFIG;
    session = next;
    const result = original(settings);
    if (session) {
      spawn();
    }
    return result;
  });
  wrap(world, 'spawnWave', (original, ...args) => {
    if (!session || !world.bossMode) {
      return original(...args);
    }
  });
  wrap(world, 'ai', (original, enemy, dt) => {
    if (session && enemy === boss) {
      updateBoss(dt);
    } else {
      return original(enemy, dt);
    }
  });
  wrap(world, 'invulnerable', (original, target, parryAttacker) => {
    if (session && target === boss && world.clock < state.warpUntil) {
      return true;
    }
    return original(target, parryAttacker);
  });
  wrap(world, 'hit', (original, attacker, target, data, critical = false) => {
    if (session && attacker === world.player && target === boss) {
      if (!critical && !isOpening()) {
        return original(attacker, target, data, critical);
      }
      return original(attacker, target, {
        ...data,
        ar: data.ar * (critical ? 2.15 : 1.35)
      }, critical);
    }
    const result = original(attacker, target, data, critical);
    if (session && attacker === boss && boss.state === 'parried' && !state.parried) {
      onParried();
    }
    return result;
  });
  wrap(world, 'kill', (original, target, ...args) => {
    const result = original(target, ...args);
    if (session && world.finished) {
      clearThreats();
      fx.burst(boss.x, 1.4, boss.z, target === boss ? 16766207 : 10055887, 32, 4);
      if (target === boss) {
        state.stage = 'defeated';
        world.say(`${config.name}を撃破`);
      }
    }
    return result;
  });
  wrap(world, 'step', (original, dt, ...args) => {
    const before = world.clock;
    const oldPlayer = session ? {
      x: world.player.x,
      z: world.player.z
    } : null;
    const result = original(dt, ...args);
    if (session && state && !world.finished && world.clock > before) {
      updateThreats(world.clock - before, oldPlayer);
      lastPlayer = {
        x: world.player.x,
        z: world.player.z
      };
    }
    return result;
  });
  wrap(hud, 'updateWave', (original, ...args) => {
    const result = original(...args);
    if (session) {
      doc.getElementById('wave-status').hidden = true;
    }
    return result;
  });
  wrap(hud, 'syncEnemies', (original, ...args) => {
    const result = original(...args);
    if (session && boss) {
      hud.enemyEls.get(boss.id)?.querySelector('span')?.replaceChildren(doc.createTextNode(config.name));
    }
    return result;
  });
  wrap(scene, 'update', (original, dt, clock, input, title = false) => {
    if (session && model) {
      updateVisuals(app.mode === 'play' ? dt : 0);
    }
    return original(dt, clock, input, title);
  });
  wrap(scene, 'bind', (original, ...args) => {
    const result = original(...args);
    hideHostRig();
    return result;
  });
  function hideHostRig() {
    for (const rig of scene.rigs) {
      if (rig.actor === boss && !rig.bossHidden) {
        rig.bossHidden = true;
        rig.root.visible = false;
        rig.update = () => {
          rig.root.visible = false;
        };
      }
    }
  }
  function isOpening() {
    return !!boss && (['parried', 'victim'].includes(boss.state) || state.stage === 'opening' || state.stage === 'melee' && !state.chainNext && boss.time >= boss.data.windup + boss.data.active);
  }
  function warp(near = false) {
    const player = world.player;
    const from = {
      x: boss.x,
      z: boss.z
    };
    let destination;
    if (near) {
      const aroundPlayer = angle => ({
        x: player.x + Math.sin(angle) * 2.45,
        z: player.z + Math.cos(angle) * 2.45
      });
      const offsets = [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2];
      destination = offsets.map(offset => aroundPlayer(player.angle + offset))
        .find(point => Math.abs(point.x) <= 10.5 && Math.abs(point.z) <= 10.5) ||
        aroundPlayer(Math.atan2(-player.x, -player.z));
    } else {
      const candidates = Array.from({ length: 24 }, (_, i) => {
        const a = i * TAU / 24 + state.cursor * 0.29;
        return {
          x: Math.sin(a) * 9.4,
          z: Math.cos(a) * 9.4
        };
      }).filter(point => gap(point, player) >= BOSS_CONFIG.warpDistance && gap(point, player) <= 15.5);
      candidates.sort((a, b) => {
        const score = point => -Math.abs(gap(point, player) - 11.5) - Math.abs(delta(player.angle, bearing(player, point))) * 2.8;
        return score(b) - score(a);
      });
      destination = candidates[0] || {
        x: -player.x * 0.7,
        z: -player.z * 0.7
      };
    }
    fx.portal(from.x, from.z, 9791720);
    fx.portal(destination.x, destination.z, near ? 16761989 : 12296447, 1.2);
    boss.x = destination.x;
    boss.z = destination.z;
    boss.y = 0;
    boss.angle = bearing(boss, player);
    state.warpUntil = world.clock + 0.32;
    state.warpCooldown = 1.05;
    world.emit('bossWarp', boss, {
      near,
      from
    });
  }
  function beginPattern(index, { followUp = false, chainNext = false } = {}) {
    if (!Number.isInteger(index) || index < 0 || index >= BOSS_PATTERNS.length) {
      throw new RangeError('Pattern index must be an integer from 0 to 9.');
    }
    if (['critical', 'victim'].includes(world.player.state) || boss.state === 'victim') {
      return false;
    }
    if (config === ERIS_CONFIG) {
      for (const portal of state.portalPoints || []) portal.mesh?.removeFromParent();
      weaponEffect?.group.removeFromParent();
      weaponEffect = null;
    } else if (followUp && !BOSS_PATTERNS[index].parryable) {
      for (const portal of state.portalPoints || []) portal.mesh?.removeFromParent();
    } else {
      clearThreats();
    }
    world.setState(boss, 'idle');
    state.pattern = BOSS_PATTERNS[index];
    state.chainNext = chainNext;
    state.followUp = followUp;
    state.castWindup = followUp ? .12 : state.pattern.windup;
    state.time = state.fired = 0;
    state.parried = false;
    state.stage = state.pattern.parryable ? 'approach' : 'cast';
    state.duration = state.pattern.parryable ? (followUp ? .08 : .62)
      : chainNext ? state.castWindup + RANGED_VOLLEY_SPANS[index] / 1.17 + .08
        : state.pattern.duration - state.pattern.windup + state.castWindup;
    state.aim = bearing(boss, world.player);
    state.portalPoints = null;
    state.persistent = config === ERIS_CONFIG && (index === 3 || index === 6);
    if (state.persistent) {
      persistentCasts.push({
        pattern: state.pattern,
        time: 0,
        castWindup: state.castWindup,
        fired: 0,
        extended: true,
        duration: state.castWindup + RANGED_VOLLEY_SPANS[index] * 4 / 1.17,
        portalPoints: null
      });
      state.duration = state.castWindup + .08;
    }
    state.history.push(state.pattern.id);
    if (state.history.length > 50) {
      state.history.shift();
    }
    if (state.pattern.parryable) {
      if (!followUp) warp(true);
      world.say(`${ state.pattern.name } — 接近！ R / LTでパリィ`);
    } else {
      if (gap(boss, world.player) < 8 || gap(boss, world.player) > 16) {
        warp();
      }
      world.say(`${ state.pattern.name } — ローリング / ガード`);
    }
    fx.ring(boss.x, 0.06, boss.z, state.pattern.color, 1.3, state.pattern.windup);
    fx.ring(boss.x, 1.5, boss.z, state.pattern.color, 0.9, state.pattern.windup, false);
    if (!state.pattern.parryable) {
      fx.castGlyph(state.pattern, boss);
    }
    if (state.pattern.id === 'prism') {
      createPrismPortals(state.persistent ? persistentCasts.at(-1) : state);
    }
    world.emit('bossPattern', boss, {
      pattern: state.pattern.id,
      index,
      followUp,
      chainNext,
      parryable: state.pattern.parryable
    });
    return true;
  }
  function attackMultiplier() {
    return config === ERIS_CONFIG && boss.hp <= boss.maxHp * .5 ? 2 : 1;
  }
  function meleeMotionSpeed() {
    return config === ERIS_CONFIG ? (boss.hp <= boss.maxHp * .5 ? 4 : 2) : 1;
  }
  function startMelee() {
    const pattern = state.pattern;
    const distance = gap(boss, world.player);
    if (distance < 1.8 || distance > 3) warp(true);
    const motionSpeed = meleeMotionSpeed();
    const windup = (state.followUp ? pattern.windup * .45 : pattern.windup) / motionSpeed;
    const active = pattern.active / motionSpeed;
    const recovery = (state.chainNext ? .12 : pattern.recovery) / motionSpeed;
    const kind = pattern.id === 'hammer' ? 'heavy' : 'light';
    world.setState(boss, 'idle');
    world.startMove(boss, basicMoveId('sword', kind, false, pattern.id === 'lance' ? 1 : 0));
    const motion = pattern.id === 'scythe' ? 'slash' : pattern.id === 'lance' ? 'thrust' : 'overhead';
    Object.assign(boss.data, {
      windup,
      active,
      recovery,
      duration: windup + active + recovery,
      range: 3.15,
      ar: pattern.ar * attackMultiplier(),
      bossMotionSpeed: motionSpeed,
      bossPattern: pattern.id,
      poise: 75,
      staminaDamage: 95,
      lunge: 0,
      approach: 0,
      motion,
      motionId: `basic.${ motion }`,
      kind: 'magicMelee',
      label: pattern.name,
      damageType: 'magic',
      unparryable: false,
      unguardable: false,
      trajectory: {
        start: 1.15,
        travel: 2.3,
        interpolation: 'smooth'
      },
      combo: 0,
      continuous: true
    });
    boss.duration = boss.data.duration;
    boss.angle = bearing(boss, world.player);
    state.stage = 'melee';
    state.time = 0;
    weaponEffect = fx.melee(pattern, boss);
    state.meleeFlash = false;
  }
  function onParried() {
    state.schedule.cancelCombo();
    state.chainNext = false;
    state.parried = true;
    state.stage = 'broken';
    state.time = 0;
    clearThreats();
    fx.burst(boss.x, 1.35, boss.z, 16773041, 24, 2.8);
    fx.ring(boss.x, 1.4, boss.z, 16773041, 1.3, 0.8, false);
    world.say('パリィ成功！ J / RBで致命の一撃');
  }
  function updateBoss(dt) {
    if (world.finished || boss.hp <= 0) {
      return;
    }
    state.warpCooldown -= dt;
    if (boss.hp <= boss.maxHp * 0.5 && !state.phaseAnnounced) {
      state.phase = 2;
      state.phaseAnnounced = true;
      fx.burst(boss.x, 1.5, boss.z, 16223975, 28, 3.7);
      if (config === ERIS_CONFIG && boss.state === 'attack') {
        const motionSpeed = meleeMotionSpeed();
        const ratio = motionSpeed / boss.data.bossMotionSpeed;
        for (const key of ['windup', 'active', 'recovery', 'duration']) boss.data[key] /= ratio;
        boss.time /= ratio;
        boss.duration = boss.data.duration;
        boss.data.ar = state.pattern.ar * attackMultiplier();
        boss.data.bossMotionSpeed = motionSpeed;
      }
      world.say(config === ERIS_CONFIG ? '争いの女神 — 近接速度と全攻撃力がさらに2倍' : '蝕み — 魔法と近接攻撃が2連続に強化');
      world.emit('bossPhase', boss, { phase: 2 });
    }
    if (boss.state === 'parried' || boss.state === 'victim') {
      if (!state.parried) {
        onParried();
      }
      return;
    }
    if (state.stage === 'broken') {
      state.stage = 'opening';
      state.time = 0;
      state.duration = 1.2;
    }
    state.time += dt;
    if (state.stage === 'melee') {
      if (boss.state !== 'attack') {
        weaponEffect?.group.removeFromParent();
        weaponEffect = null;
        if (state.chainNext) {
          startNextPattern();
          return;
        }
        state.stage = 'opening';
        state.time = 0;
        state.duration = 0.5;
      }
      return;
    }
    if (state.stage === 'approach') {
      if (boss.state === 'idle') {
        const approachTime = Math.min(dt, Math.max(0, state.duration - (state.time - dt)));
        const distance = gap(boss, world.player);
        const movement = Math.min(MELEE_APPROACH_SPEED * approachTime, Math.max(0, distance - MELEE_APPROACH_GAP));
        boss.angle = bearing(boss, world.player);
        boss.x += Math.sin(boss.angle) * movement;
        boss.z += Math.cos(boss.angle) * movement;
      }
      if (state.time >= state.duration) {
        startMelee();
      }
      return;
    }
    if (state.stage === 'cast') {
      if ((gap(boss, world.player) < BOSS_CONFIG.keepAway || gap(boss, world.player) > 16) && state.warpCooldown <= 0) {
        warp();
      }
      boss.angle += delta(boss.angle, bearing(boss, world.player)) * Math.min(1, dt * 3);
      if (!state.persistent) emitPattern();
      if (state.time >= state.duration) {
        state.stage = 'breather';
        state.time = 0;
        state.duration = state.chainNext ? .10 : 1.15;
      }
      return;
    }
    if (state.stage === 'breather' && (gap(boss, world.player) < BOSS_CONFIG.keepAway || gap(boss, world.player) > 16) && state.warpCooldown <= 0) {
      warp();
    }
    if (state.time >= state.duration) {
      if (state.stage === 'opening') {
        warp();
      }
      startNextPattern();
    }
  }
  function startNextPattern() {
    if (['critical', 'victim'].includes(world.player.state) || boss.state === 'victim') return;
    state.cursor++;
    const attack = repeated === null ? state.schedule.next(state.phase)
      : { index: repeated, followUp: false, chainNext: false };
    beginPattern(attack.index, attack);
  }
  function shoot(pattern, angle, speed, origin = boss, color = pattern.color, radius = 0.21) {
    if (projectiles.length >= BOSS_CONFIG.projectileLimit) {
      return;
    }
    const mesh = fx.bolt(pattern, color);
    const x = origin.x;
    const z = origin.z;
    mesh.position.set(x, 1, z);
    mesh.rotation.y = angle;
    projectiles.push({
      id: serial++,
      x,
      z,
      angle,
      speed: speed * (state.phase === 2 ? 1.16 : 1),
      radius,
      life: 5,
      pattern,
      color,
      mesh,
      vx: Math.sin(angle),
      vz: Math.cos(angle)
    });
  }
  function fan(pattern, count, spread, speed, angle = bearing(boss, world.player), origin = boss) {
    for (let i = 0; i < count; i++) {
      shoot(pattern, angle + (i - (count - 1) / 2) * spread, speed, origin);
    }
    fx.burst(origin.x, 1.3, origin.z, pattern.color, 6, 0.8);
    fx.ring(origin.x, 1.2, origin.z, pattern.color, 0.7, 0.4, false);
  }
  function emitPattern(cast = state) {
    const pattern = cast.pattern;
    const speed = state.phase === 2 ? 1.17 : 1;
    const t = (cast.time - cast.castWindup) * speed;
    if (t < 0) {
      return;
    }
    const due = (count, interval, callback) => {
      while (cast.fired < count && t + 1e-9 >= cast.fired * interval) {
        if (pattern.id !== 'thunder' && (pattern.id !== 'spiral' || cast.fired % 5 === 0)) {
          world.emit('bossAttack', boss, { pattern: pattern.id });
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
      due(5, 0.34, i => fan(pattern, 7, 0.075, 10.3, bearing(boss, world.player) + (i % 2 ? 0.04 : -0.04)));
      break;
    case 'thunder':
      due(cast.extended ? 13 : 4, 0.61, i => {
        const player = world.player;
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
          hazards.push({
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
          shoot(pattern, j * TAU / 32 + i * 0.065, 5.5 + i * 0.6, boss, pattern.color, 0.23);
        }
        fx.ring(boss.x, 1, boss.z, pattern.color, 2, 0.75);
      });
      break;
    case 'spiral':
      due(30, 0.095, i => {
        const angle = cast.aim + i * 0.18;
        shoot(pattern, angle, 6.5);
        shoot(pattern, angle + Math.PI, 6.5);
        if (i % 5 === 0) {
          fx.ring(boss.x, 1.2, boss.z, pattern.color, 0.7, 0.45, false);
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
  function createPrismPortals(cast = state) {
    cast.portalPoints = Array.from({ length: 6 }, (_, i) => {
      const a = i * TAU / 6 + 0.25;
      const point = {
        x: Math.sin(a) * 10.4,
        z: Math.cos(a) * 10.4,
        color: [16743886, 10456063, 7593983, 8519614, 16768130, 16753277][i]
      };
      point.angle = bearing(point, world.player);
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
  function magicContact(pattern, origin, angle) {
    const player = world.player;
    if (world.clock < state.hurtUntil) {
      return;
    }
    const source = {
      ...boss,
      x: origin.x,
      z: origin.z,
      angle,
      twoHand: true,
      buff: 'none',
      state: 'idle'
    };
    const hp = player.hp;
    const stamina = player.stamina;
    world.hit(source, player, {
      ar: pattern.ar * attackMultiplier(),
      poise: 36,
      staminaDamage: 47,
      kind: 'magic',
      damageType: 'magic',
      unparryable: true,
      unguardable: false,
      continuous: true,
      bleed: 0
    });
    if (player.hp < hp || player.stamina < stamina) {
      state.hurtUntil = world.clock + 0.18;
    }
  }
  function updateThreats(dt, previousPlayer) {
    for (let i = persistentCasts.length - 1; i >= 0; i--) {
      const cast = persistentCasts[i];
      cast.time += dt;
      emitPattern(cast);
      if (cast.time >= cast.duration) {
        for (const portal of cast.portalPoints || []) portal.mesh?.removeFromParent();
        persistentCasts.splice(i, 1);
      }
    }
    const player = world.player;
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const projectile = projectiles[i];
      const ax = projectile.x;
      const az = projectile.z;
      projectile.x += projectile.vx * projectile.speed * dt;
      projectile.z += projectile.vz * projectile.speed * dt;
      projectile.life -= dt;
      const previous = previousPlayer || lastPlayer || player;
      const touching = sweptDistance(0, 0, ax - previous.x, az - previous.z, projectile.x - player.x, projectile.z - player.z) < projectile.radius + 0.34;
      if (touching && Math.abs(player.y) < 0.9) {
        magicContact(projectile.pattern, {
          x: ax - projectile.vx * 0.5,
          z: az - projectile.vz * 0.5
        }, projectile.angle);
        fx.burst(projectile.x, 1.05, projectile.z, projectile.color, 4, 0.6);
      }
      if (touching || projectile.life <= 0 || Math.abs(projectile.x) > 13.2 || Math.abs(projectile.z) > 13.2 || world.finished) {
        projectile.mesh.removeFromParent();
        projectiles.splice(i, 1);
      } else {
        projectile.mesh.position.set(projectile.x, 1, projectile.z);
        if (projectile.pattern.id === 'astral') {
          projectile.mesh.children[0].rotation.z += dt * 5;
        }
      }
      if (world.finished) {
        break;
      }
    }
    for (let i = hazards.length - 1; i >= 0 && !world.finished; i--) {
      const hazard = hazards[i];
      hazard.time += dt;
      hazard.mesh.rotation.y = hazard.time * 1.8;
      hazard.mesh.scale.setScalar(0.85 + 0.15 * Math.sin(hazard.time * 24));
      if (hazard.time >= hazard.delay) {
        if (hazard.audible) world.emit('bossAttack', boss, { pattern: hazard.pattern.id });
        fx.lightning(hazard.x, hazard.z, hazard.pattern.color);
        if (gap(player, hazard) < hazard.radius + 0.32 && player.y < 0.9) {
          magicContact(hazard.pattern, boss, bearing(boss, player));
        }
        hazard.mesh.removeFromParent();
        hazards.splice(i, 1);
      }
    }
  }
  function updateVisuals(dt) {
    hideHostRig();
    fx.update(dt);
    model.position.set(boss.x, boss.y, boss.z);
    model.rotation.y = boss.angle;
    const warpLeft = state.warpUntil - world.clock;
    model.scale.setScalar(warpLeft > 0 ? 0.25 + 0.75 * (1 - warpLeft / 0.32) : 1);
    model.userData.update?.(world.clock, boss, state);
    if (arena) {
      for (let i = 2; i < arena.children.length; i++) {
        arena.children[i].rotation.y = world.clock * 0.5;
      }
    }
    if (weaponEffect && boss.state === 'attack') {
      const {group, core, glow} = weaponEffect;
      const pattern = state.pattern;
      const time = boss.time;
      const windup = boss.data.windup;
      const activeDuration = boss.data.active;
      const motionSpeed = boss.data.bossMotionSpeed || 1;
      const active = ease((time - windup) / activeDuration);
      const prepare = ease(time / windup);
      const remaining = time > windup + activeDuration ? 1 - ease((time - windup - activeDuration) / (0.45 / motionSpeed)) : 1;
      group.position.set(boss.x, 1.1, boss.z);
      group.rotation.set(0, boss.angle, 0);
      group.scale.setScalar(remaining);
      if (pattern.id === 'scythe') {
        core.rotation.set(Math.PI / 2, 0, -1.15 + 2.3 * active);
        core.scale.setScalar(0.4 + 0.6 * prepare);
        core.position.set(0, 0.15, 0.2);
        glow.position.set(Math.sin(1.15 - 2.3 * active) * 1.5, 0, 1.3);
      } else if (pattern.id === 'lance') {
        core.rotation.x = Math.PI / 2;
        core.position.set(0, 0.1, 0.6 + active * 1.1);
        core.scale.setScalar(0.25 + 0.75 * prepare);
        glow.position.copy(core.position);
      } else {
        core.scale.set(1.4 * prepare, 0.75 * prepare, 1 * prepare);
        core.position.set(0, 1.65 * (1 - active), 0.6 + active * 1.9);
        core.rotation.z = time * motionSpeed * 1.8;
        glow.position.copy(core.position);
      }
      if (time >= windup && !state.meleeFlash) {
        state.meleeFlash = true;
        fx.ring(boss.x, 0.07, boss.z, pattern.color, pattern.id === 'hammer' ? 2.1 : 1.3);
        if (pattern.id === 'hammer') {
          fx.burst(boss.x + Math.sin(boss.angle) * 1.8, 0.5, boss.z + Math.cos(boss.angle) * 1.8, pattern.color, 16, 2.3);
        }
      }
    } else {
      state.meleeFlash = false;
    }
    bossHud.hidden = app.mode !== 'play' && app.mode !== 'pause';
    fill.style.transform = `scaleX(${ Math.max(0, boss.hp / boss.maxHp) })`;
    hpNumber.textContent = `${ Math.ceil(boss.hp).toLocaleString() } / ${ boss.maxHp.toLocaleString() }`;
    health.setAttribute('aria-valuenow', String(Math.ceil(boss.hp)));
    phase.textContent = config === ERIS_CONFIG ? (state.phaseAnnounced ? '蝕み · 激化' : '蝕み') : state.phase === 2 ? 'PHASE II · 蝕み' : 'PHASE I';
    bossHud.dataset.opening = String(isOpening());
    cue.textContent = repeated !== null ? `反復 ${ repeated + 1 }/10 · ${ state.pattern?.name || '準備中' }` : boss.state === 'parried' ? 'パリィ成功 — J / RB で致命' : isOpening() ? '反撃のチャンス — 接近して攻撃' : state.stage === 'approach' || state.stage === 'melee' ? `${ state.pattern.name } — R / LT でパリィ可能` : state.pattern ? `${ state.pattern.name } — 回避 / ガード` : '弾幕をしのぎ、魔女の接近を待て';
  }
  const api = {
    get config() { return config; },
    patterns: BOSS_PATTERNS,
    button,
    erisButton,
    start(mode = 'selene') {
      if (mode !== 'selene' && mode !== 'eris') throw new RangeError('Use selene or eris.');
      (mode === 'eris' ? erisButton : button).click();
    },
    forcePattern(index) {
      if (!session || !boss || world.finished || app.mode !== 'play') {
        throw new Error('Start a living boss battle before forcing an attack.');
      }
      return beginPattern(index);
    },
    repeatPattern(index = null) {
      if (index !== null && (!Number.isInteger(index) || index < 0 || index > 9)) {
        throw new RangeError('Use 0..9, or null to restore all ten attacks.');
      }
      repeated = index;
      if (session && !world.finished && index !== null) {
        return api.forcePattern(index);
      }
    },
    setModelFactory(factory) {
      if (typeof factory !== 'function') {
        throw new TypeError('Provide a model factory function.');
      }
      const previous = modelFactory;
      modelFactory = factory;
      try {
        if (boss) {
          buildModel();
        }
      } catch (error) {
        modelFactory = previous;
        throw error;
      }
    },
    snapshot() {
      return {
        active: session,
        name: boss?.bossName,
        mode: config === ERIS_CONFIG ? 'eris' : 'selene',
        attackMultiplier: boss ? attackMultiplier() : undefined,
        hp: boss?.hp,
        maxHp: boss?.maxHp,
        phase: state?.phase,
        stage: state?.stage,
        chainNext: state?.chainNext,
        followUp: state?.followUp,
        pattern: state?.pattern?.id,
        bossState: boss?.state,
        opening: state && isOpening(),
        projectiles: projectiles.length,
        hazards: hazards.length,
        effects: fx.fleeting.length,
        persistentCasts: persistentCasts.map(cast => ({
          pattern: cast.pattern.id, time: cast.time, duration: cast.duration, fired: cast.fired
        })),
        repeated,
        history: state?.history.slice(),
        stamina: {
          maxStamina: world.player.maxStamina,
          stunned: world.player.stunRemaining || 0
        }
      };
    },
    uninstall() {
      if (app.boss !== api) {
        return;
      }
      const returnHome = session;
      session = false;
      teardownBattle();
      for (const remove of originals.reverse()) remove();
      const buttons = app.enemyPreview?.buttons;
      for (const node of navigationNodes) {
        const index = buttons?.indexOf(node);
        if (index >= 0) {
          buttons.splice(index, 1);
        }
      }
      launchPanel.remove();
      bossHud.remove();
      style.remove();
      fx.dispose();
      delete app.boss;
      if (globalThis.window?.__emberBoss === api) {
        delete window.__emberBoss;
      }
      if (returnHome) {
        app.home();
      }
    }
  };
  app.boss = api;
  if (globalThis.window) {
    window.__emberBoss = api;
  }
  if (import.meta.hot) {
    import.meta.hot.dispose(() => api.uninstall());
  }
  return api;
}
export async function browserBoot(host = window) {
  for (let tries = 0; tries < 300; tries++) {
    if (host.__emberBossHostLoading || host.__emberBoss) return;
    if (host.__ember) return installBoss(host.__ember);
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  throw new Error('ゲーム本体の起動が完了しませんでした。ページを再読み込みしてください。');
}
async function launchServer() {
  const {fileURLToPath} = await import('node:url');
  const {dirname, resolve} = await import('node:path');
  const filename = fileURLToPath(import.meta.url);
  if (resolve(process.argv[1] || '') !== resolve(filename)) {
    return;
  }
  const serverPackage = 'vi' + 'te';
  const {createServer} = await import(serverPackage);
  const portIndex = process.argv.indexOf('--port');
  const port = portIndex >= 0 ? Number(process.argv[portIndex + 1]) : 5173;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new RangeError('--port must be 1..65535');
  }
  const server = await createServer({
    root: dirname(filename),
    server: {
      host: '127.0.0.1',
      port,
      strictPort: true
    },
    plugins: [{
        name: 'boss-single-file-launcher',
        configureServer(vite) {
          vite.middlewares.use((request, response, next) => {
            if (request.url?.split('?')[0] === '/' || request.url?.split('?')[0] === '/index.html') {
              request.url = '/game.html';
            }
            next();
          });
        },
        transformIndexHtml: {
          order: 'pre',
          handler(html) {
            return html.replace(/<script>if\(location\.pathname\.endsWith\('\/game\.html'\).*?<\/script>/, '');
          }
        }
      }]
  });
  await server.listen();
  console.log(`\nEMBER + ラスボスモード\nhttp://127.0.0.1:${ port }/game.html\n既存ファイルの変更なし。終了: Ctrl+C\n`);
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, async () => {
      await server.close();
      process.exit(0);
    });
  }
}
if (typeof window !== 'undefined' && typeof document !== 'undefined' && !window.__emberBossHostLoading) {
  browserBoot().catch(error => {
    console.error('[boss.js]', error);
    const notice = document.createElement('p');
    notice.id = 'boss-load-error';
    notice.textContent = `ラスボスモードの読み込みに失敗しました: ${ error.message }`;
    notice.style.cssText = 'position:fixed;bottom:15px;left:15px;z-index:1000;padding:12px;background:#321e31;color:#ffe0ef;max-width:90vw';
    document.body.append(notice);
  });
} else if (typeof process !== 'undefined' && process.versions?.node) {
  launchServer().catch(error => { console.error(error); process.exitCode = 1; });
}
