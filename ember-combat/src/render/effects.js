import * as THREE from 'three';
const MAX_BLOOD_MARKS = 35;
const EFFECT_COLORS = {
  blood: 8068883,
  impactSpark: 15911545,
  bloodMark: 3809563,
  dust: 8550760,
  guardSpark: 16765843,
  healing: 15051083,
  blossom: 10205531,
  fireResin: 15111994,
  ironFlesh: 10790553,
  magicResin: 7580107,
  fire: 16094261,
  magic: 6071039,
  lightning: 12906495,
  curse: 6648440
};

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.bloodMarks = [];
    this.particleGeometry = new THREE.BoxGeometry(1, 1, 1);
  }
  burst(x, y, z, color, count, speed = 2, size = 0.035, lifetimeSeconds = 0.45, gravity = 8) {
    for (let index = 0; index < count; index++) {
      const mesh = new THREE.Mesh(this.particleGeometry, new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.9
      }));
      mesh.position.set(x, y, z);
      mesh.scale.set(size * (0.5 + Math.random()), size * (0.5 + Math.random()), size * (0.5 + Math.random()));
      mesh.rotation.set(Math.random() * 6, Math.random() * 6, 0);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3((Math.random() - 0.5) * speed, (Math.random() * 0.8 + 0.2) * speed, (Math.random() - 0.5) * speed),
        remainingLife: lifetimeSeconds * (0.5 + Math.random() * 0.5),
        fadeDuration: lifetimeSeconds,
        gravity
      });
    }
  }
  dust(event, count = 9) {
    this.burst(event.x, event.y + 0.08, event.z, EFFECT_COLORS.dust, count, 1.4, 0.12, 0.65, 1);
  }
  addBloodMark(event) {
    const mark = new THREE.Mesh(new THREE.CircleGeometry(0.15 + Math.random() * 0.15, 7), new THREE.MeshBasicMaterial({
      color: EFFECT_COLORS.bloodMark,
      transparent: true,
      opacity: 0.65,
      depthWrite: false
    }));
    mark.rotation.x = -Math.PI / 2;
    mark.position.set(event.x, event.y + 0.015 + Math.random() * 0.003, event.z);
    this.scene.add(mark);
    this.bloodMarks.push(mark);
    if (this.bloodMarks.length > MAX_BLOOD_MARKS) {
      this.removeBloodMark(this.bloodMarks.shift());
    }
  }
  emitDamageParticles(event) {
    this.burst(event.x, event.y + 1.1, event.z, EFFECT_COLORS.blood, event.critical ? 44 : 15, event.critical ? 4 : 2.5, 0.045, 0.6);
    if (!event.critical) {
      this.burst(event.x, event.y + 1.15, event.z, EFFECT_COLORS.impactSpark, 5, 2, 0.021, 0.18);
    }
    this.addBloodMark(event);
  }
  emitGuardParticles(event) {
    this.burst(event.x, event.y + 1.2, event.z, EFFECT_COLORS.guardSpark, event.type === 'parry' ? 42 : 23, 4, 0.03, event.type === 'parry' ? 0.7 : 0.3);
    this.dust(event, 5);
    if (event.chip > 0) {
      this.burst(event.x, event.y + 1, event.z, EFFECT_COLORS.blood, 5, 1, 0.025, 0.35);
    }
  }
  event(event) {
    if (event.type === 'hit' || event.type === 'bleed') {
      this.emitDamageParticles(event);
    } else if (['block', 'parry', 'guardbreak'].includes(event.type)) {
      this.emitGuardParticles(event);
    } else if (event.type === 'roll' || event.type === 'land') {
      this.dust(event, event.weight === 'heavy' ? 22 : event.weight === 'light' ? 5 : 10);
    } else if (event.type === 'heal') {
      this.burst(event.x, event.y + 0.8, event.z, EFFECT_COLORS.healing, 30, 0.7, 0.035, 1.2, -0.8);
    } else if (event.type === 'itemUsed') {
      const color = event.item === 'blossom' ? EFFECT_COLORS.blossom : event.item === 'fire' ? EFFECT_COLORS.fireResin : event.item === 'ironflesh' ? EFFECT_COLORS.ironFlesh : EFFECT_COLORS.magicResin;
      this.burst(event.x, event.y + 1, event.z, color, 20, 0.8, 0.03, 0.7, -0.5);
    } else if (event.type === 'element') {
      const color = event.element === 'fire' ? EFFECT_COLORS.fire : event.element === 'magic' ? EFFECT_COLORS.magic : EFFECT_COLORS.lightning;
      this.burst(event.x, event.y + 1, event.z, color, 22, 2, 0.04, 0.5, 1);
    } else if (event.type === 'death') {
      this.dust(event, 10);
    } else if (event.type === 'curse') {
      this.burst(event.x, event.y + 0.8, event.z, EFFECT_COLORS.curse, 44, 1.2, 0.18, 2.5, 0.2);
    }
  }
  removeParticle(particle) {
    this.scene.remove(particle.mesh);
    particle.mesh.material.dispose();
  }
  removeBloodMark(mark) {
    this.scene.remove(mark);
    mark.geometry.dispose();
    mark.material.dispose();
  }
  update(deltaTime) {
    for (let index = this.particles.length - 1; index >= 0; index--) {
      const particle = this.particles[index];
      particle.remainingLife -= deltaTime;
      if (particle.remainingLife <= 0) {
        this.removeParticle(particle);
        this.particles.splice(index, 1);
        continue;
      }
      particle.velocity.y -= particle.gravity * deltaTime;
      particle.mesh.position.addScaledVector(particle.velocity, deltaTime);
      particle.mesh.material.opacity = Math.max(0, particle.remainingLife / particle.fadeDuration);
      particle.mesh.rotation.x += deltaTime * 3;
    }
  }
  clear() {
    for (const particle of this.particles) {
      this.removeParticle(particle);
    }
    for (const mark of this.bloodMarks) {
      this.removeBloodMark(mark);
    }
    this.particles = [];
    this.bloodMarks = [];
  }
}
