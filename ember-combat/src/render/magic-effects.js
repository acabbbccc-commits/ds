import { BOSS_CONFIG, BOSS_PATTERNS } from '../data/witch.js';
import { clamp } from '../core/math.js';
const TAU = Math.PI * 2;
const ease = value => { const x = clamp(value, 0, 1); return x * x * (3 - 2 * x); };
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
