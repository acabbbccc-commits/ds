import * as THREE from 'three';
import { Rig } from './rig.js';
import { Effects } from './effects.js';
import { CombatCamera } from './camera.js';
import {
  attackFrame,
  attackSweep
} from '../combat/attack-motion.js';

export class Scene {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(2107431);
    this.scene.fog = new THREE.FogExp2(2107431, 0.027);
    this.camera = new THREE.PerspectiveCamera(48, 1, 0.1, 90);
    this.cameraRig = new CombatCamera(this.camera);
    this.shake = 0;
    this.scene.add(new THREE.HemisphereLight(12700100, 4932665, 2));
    this.inspectionLight = new THREE.DirectionalLight(14477043, 3);
    this.inspectionLight.visible = false;
    this.scene.add(this.inspectionLight);
    this.scene.add(this.inspectionLight.target);
    const sun = new THREE.DirectionalLight(16766368, 3.1);
    sun.position.set(-8, 15, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -16;
    sun.shadow.camera.right = 16;
    sun.shadow.camera.top = 16;
    sun.shadow.camera.bottom = -16;
    sun.shadow.normalBias = 0.035;
    this.scene.add(sun);
    this.rigs = [];
    this.fx = new Effects(this.scene);
    this.makeArena();
    this.resize();
    addEventListener('resize', () => this.resize());
    this.projectileMeshes = new Map();
    this.attackDebug = new THREE.Group();
    this.scene.add(this.attackDebug);
  }
  makeArena() {
    const floor = new THREE.MeshStandardMaterial({
      color: 6645853,
      roughness: 1,
      flatShading: true
    });
    const stone = new THREE.MeshStandardMaterial({
      color: 5659474,
      roughness: 0.95,
      flatShading: true
    });
    const ground = new THREE.Mesh(new THREE.BoxGeometry(25, 0.5, 25), floor);
    ground.position.y = -0.27;
    ground.receiveShadow = true;
    this.scene.add(ground);
    const lines = new THREE.GridHelper(24, 24, 4672837, 5659474);
    lines.position.y = 0.003;
    lines.material.transparent = true;
    lines.material.opacity = 0.5;
    this.scene.add(lines);
    const block = (x, y, z, w, h, d, material = stone) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      this.scene.add(m);
      return m;
    };
    for (const z of [-12.5, 12.5]) {
      block(0, 0.45, z, 26, 0.9, 0.55);
      for (let x = -12; x <= 12; x += 3) {
        block(x, 1, z, 0.8, 1.8, 0.8);
      }
    }
    for (const x of [-12.5, 12.5]) {
      block(x, 0.45, 0, 0.55, 0.9, 25);
      for (let z = -9; z <= 9; z += 3) {
        block(x, 1, z, 0.8, 1.8, 0.8);
      }
    }
    for (const [x, z, height] of [[-21,-16,12], [-14,-23,16], [0,-25,10], [16,-20,19], [23,-12,13]]) {
      block(x, height / 2 - 1, z, 5, height, 5, new THREE.MeshStandardMaterial({
        color: 3161143,
        roughness: 1
      }));
    }
    this.fire = new THREE.Group();
    this.fire.position.set(8, 0.04, 6);
    this.scene.add(this.fire);
    const sword = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, 0.045), new THREE.MeshStandardMaterial({
      color: 10459781,
      metalness: 0.7,
      roughness: 0.4
    }));
    sword.position.y = 0.5;
    sword.rotation.z = -0.18;
    this.fire.add(sword);
    const coals = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 0), new THREE.MeshStandardMaterial({
      color: 8204310,
      emissive: 14834716,
      emissiveIntensity: 1.4
    }));
    coals.scale.y = 0.35;
    this.fire.add(coals);
    this.fireLight = new THREE.PointLight(16746555, 8, 6);
    this.fireLight.position.set(8, 0.7, 6);
    this.scene.add(this.fireLight);
    this.emberGeo = new THREE.BufferGeometry();
    const pos = new Float32Array(90 * 3);
    for (let i = 0; i < 90; i++) {
      pos[i * 3] = 8 + (Math.random() - 0.5) * 1.2;
      pos[i * 3 + 1] = Math.random() * 2;
      pos[i * 3 + 2] = 6 + (Math.random() - 0.5) * 1.2;
    }
    this.emberGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.embers = new THREE.Points(this.emberGeo, new THREE.PointsMaterial({
      color: 16751686,
      size: 0.035,
      transparent: true,
      opacity: 0.7,
      depthWrite: false
    }));
    this.scene.add(this.embers);
  }
  get yaw() {
    return this.cameraRig.yaw;
  }
  createRig(actor) {
    return new Rig(actor);
  }
  bind(world) {
    this.world = world;
    for (const rig of this.rigs) {
      this.scene.remove(rig.root);
      rig.dispose();
    }
    this.rigs = [
      world.player,
      ...world.enemies
    ].map(a => {
      const r = this.createRig(a);
      this.scene.add(r.root);
      return r;
    });
    this.clearProjectiles();
    this.fx.clear();
    this.cameraRig.reset(world);
    this.shake = 0;
  }
  clearProjectiles() {
    for (const projectileMesh of this.projectileMeshes.values()) {
      this.scene.remove(projectileMesh);
      projectileMesh.traverse(o => {
        o.geometry?.dispose();
        o.material?.dispose();
      });
    }
    this.projectileMeshes.clear();
  }
  updateProjectiles() {
    const current = new Set();
    for (const projectile of this.world.projectiles) {
      current.add(projectile.id);
      let group = this.projectileMeshes.get(projectile.id);
      if (!group) {
        group = new THREE.Group();
        const material = new THREE.MeshStandardMaterial({
          color: projectile.kind === 'greatArrow' ? 12232563 : 9402720,
          metalness: 0.45,
          roughness: 0.5
        });
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, projectile.length, 6), material);
        shaft.rotation.x = Math.PI / 2;
        shaft.position.z = -projectile.length / 2;
        group.add(shaft);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(projectile.kind === 'greatArrow' ? 0.065 : 0.032, 0.16, 4), material);
        tip.rotation.x = Math.PI / 2;
        group.add(tip);
        this.scene.add(group);
        this.projectileMeshes.set(projectile.id, group);
      }
      group.position.set(projectile.x, projectile.y, projectile.z);
      group.rotation.y = projectile.angle;
    }
    for (const [id, projectileMesh] of this.projectileMeshes) {
      if (!current.has(id)) {
        this.scene.remove(projectileMesh);
        projectileMesh.traverse(o => {
          o.geometry?.dispose();
          o.material?.dispose();
        });
        this.projectileMeshes.delete(id);
      }
    }
  }
  updateAttackDebug() {
    for (const child of [...this.attackDebug.children]) {
      child.geometry.dispose();
      child.material.dispose();
      this.attackDebug.remove(child);
    }
    if (!this.world.showAttackCollision) {
      return;
    }
    for (const combatant of [
        this.world.player,
        ...this.world.enemies
      ]) {
      if (combatant.state === 'attack') {
        const contactWindow = attackFrame(combatant.data, combatant.time);
        if (contactWindow.projectile || contactWindow.parryStance || contactWindow.switchToMelee) {
          continue;
        }
        const active = combatant.time >= contactWindow.windup && combatant.time < contactWindow.windup + contactWindow.active;
        const bladeAngle = contactWindow.motion === 'slash' ? attackSweep(contactWindow, combatant.time) : 0;
        const contactHalfAngle = contactWindow.motion === 'slash' ? 0.6 : contactWindow.motion === 'shieldBash' ? 0.65 : 0.3;
        const points = [new THREE.Vector3(combatant.x, combatant.y + 0.06, combatant.z)];
        for (let i = 0; i <= 24; i++) {
          const angle = combatant.angle + bladeAngle - contactHalfAngle + contactHalfAngle * 2 * i / 24;
          points.push(new THREE.Vector3(combatant.x + Math.sin(angle) * (contactWindow.range + 0.25), combatant.y + 0.06, combatant.z + Math.cos(angle) * (contactWindow.range + 0.25)));
        }
        points.push(points[0]);
        this.attackDebug.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: active ? 16750640 : 7634565 })));
      }
    }
  }
  resize() {
    const width = innerWidth;
    const height = innerHeight;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }
  event(combatEvent) {
    this.fx.event(combatEvent);
    this.cameraRig.event(combatEvent, this.world);
    if (combatEvent.type === 'hit' && (combatEvent.stagger || combatEvent.critical)) {
      this.shake = combatEvent.critical ? 0.16 : 0.06;
    }
    if (combatEvent.type === 'block') {
      this.shake = 0.045;
    }
    if (combatEvent.type === 'parry') {
      this.shake = 0.13;
    }
  }
  update(...args) {
    return this.witchMode ? this.witchMode.update.apply(this, args) : this.updateDefault(...args);
  }
  updateDefault(deltaTime, clock, input, title = false) {
    const world = this.world;
    const player = world.player;
    if (world.equipmentFault) {
      return;
    }
    const known = new Set(this.rigs.map(r => r.actor.id));
    for (const combatant of world.enemies) {
      if (!known.has(combatant.id)) {
        const rig = this.createRig(combatant);
        this.scene.add(rig.root);
        this.rigs.push(rig);
      }
    }
    const drill = world.enemyDrill || world.knightDrill;
    const preview = drill?.mode === 'preview';
    this.updateProjectiles();
    this.updateAttackDebug();
    this.inspectionLight.visible = preview;
    for (const rig of this.rigs) {
      rig.root.visible = !rig.actor.witchPlayer && !(preview && rig.actor.player);
      try {
        rig.update(deltaTime, clock);
      } catch (error) {
        world.stopForEquipmentError(error);
        throw error;
      }
    }
    this.shake = Math.max(0, this.shake - deltaTime * 0.6);
    if (preview) {
      const enemy = world.enemies[0];
      const yaw = drill.view || 0;
      const range = drill.distance || 8.7;
      this.camera.position.set(enemy.x + Math.sin(yaw) * range, enemy.y + 2.8, enemy.z + Math.cos(yaw) * range);
      this.camera.lookAt(enemy.x, enemy.y + (drill.height || 1.85), enemy.z);
      this.inspectionLight.position.copy(this.camera.position).add(new THREE.Vector3(-2, 3, 0));
      this.inspectionLight.target.position.set(enemy.x, 1.3, enemy.z);
    } else {
      this.cameraRig.update(deltaTime, clock, world, input, title, this.shake);
    }
    this.fx.update(deltaTime);
    this.fireLight.intensity = 7 + Math.sin(clock * 11) * 1.5;
    if (clock > (this.statusFxAt || 0)) {
      this.statusFxAt = clock + 0.15;
      for (const combatant of [
          player,
          ...world.enemies
        ]) {
        if (combatant.poison > 0 || combatant.toxic > 0) {
          this.fx.burst(combatant.x, combatant.y + 0.5, combatant.z, combatant.toxic > 0 ? 6640748 : 6851888, 2, 0.5, 0.055, 0.9, -0.5);
        }
        if (combatant.buff !== 'none') {
          this.fx.burst(combatant.x, combatant.y + 1, combatant.z, combatant.buff === 'fire' ? 14846759 : combatant.buff === 'magic' ? 4293849 : 12510975, 1, 0.5, 0.02, 0.35, -0.5);
        }
      }
    }
    const emberPositions = this.emberGeo.attributes.position;
    for (let i = 0; i < emberPositions.count; i++) {
      emberPositions.array[i * 3 + 1] += deltaTime * (0.18 + i % 4 * 0.1);
      if (emberPositions.array[i * 3 + 1] > 2.2) {
        emberPositions.array[i * 3 + 1] = 0;
      }
    }
    emberPositions.needsUpdate = true;
    const stage = world.enemyDrill?.mode === 'preview' ? document.getElementById('enemy-stage')?.getBoundingClientRect() : null;
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, innerWidth, innerHeight);
    if (stage?.width > 0 && stage?.height > 0) {
      this.renderer.clear();
      this.renderer.setViewport(stage.left, innerHeight - stage.bottom, stage.width, stage.height);
      this.renderer.setScissor(stage.left, innerHeight - stage.bottom, stage.width, stage.height);
      this.renderer.setScissorTest(true);
      this.camera.aspect = stage.width / stage.height;
    } else {
      this.camera.aspect = innerWidth / innerHeight;
    }
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
    this.renderer.setScissorTest(false);
  }
  project(actor, height = 1.25) {
    const screenPosition = new THREE.Vector3(actor.x, actor.y + height, actor.z).project(this.camera);
    return {
      x: (screenPosition.x * 0.5 + 0.5) * innerWidth,
      y: (-screenPosition.y * 0.5 + 0.5) * innerHeight,
      visible: screenPosition.z < 1 && screenPosition.z > -1
    };
  }
}
