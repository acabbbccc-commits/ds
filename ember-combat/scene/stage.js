import * as THREE from 'three';
import { MagicEffects } from '../boss.js';
import {
  createCharacter,
  disposeGroup
} from './characters.js';

export class CutsceneStage {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(1780268);
    this.scene.fog = new THREE.FogExp2(1780268, 0.046);
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 70);
    this.cast = new Map();
    this.castGroup = new THREE.Group();
    this.scene.add(this.castGroup);
    this.scene.add(new THREE.HemisphereLight(12966365, 5260596, 2.2));
    const sun = new THREE.DirectionalLight(16768941, 3.3);
    sun.position.set(-3, 8, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -9;
    sun.shadow.camera.right = 9;
    sun.shadow.camera.top = 9;
    sun.shadow.camera.bottom = -9;
    sun.shadow.normalBias = 0.035;
    this.scene.add(sun);
    const rim = new THREE.DirectionalLight(10933728, 2);
    rim.position.set(4, 5, -4);
    this.scene.add(rim);
    this.buildCourtyard();
    this.effects = new MagicEffects(THREE, this.scene);
  }
  buildCourtyard() {
    const stone = new THREE.MeshStandardMaterial({
      color: 5858145,
      roughness: 0.95,
      flatShading: true
    });
    const trim = new THREE.MeshStandardMaterial({
      color: 7042157,
      roughness: 0.9
    });
    const block = (x, y, z, w, h, d, surface = stone) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), surface);
      mesh.position.set(x, y, z);
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      this.scene.add(mesh);
      return mesh;
    };
    block(0, -0.2, 0, 22, 0.4, 22);
    for (let x = -5; x <= 5; x++) {
      for (let z = -3; z <= 3; z++) {
        block(x * 1.12, -0.025, z * 1.12, 1.08, 0.06, 1.08, (x + z) % 3 === 0 ? trim : stone);
      }
    }
    block(-5.7, 1.35, -4.5, 6.5, 2.7, 1);
    block(5.7, 1.35, -4.5, 6.5, 2.7, 1);
    for (const x of [-2.45, 2.45]) {
      block(x, 1.18, -4.5, 0.9, 2.36, 1.2);
      block(x, 0.16, -4.5, 1.18, 0.32, 1.45, trim);
      block(x, 2.25, -4.5, 1.08, 0.24, 1.35, trim);
    }
    for (let i = 0; i <= 12; i++) {
      const angle = i * Math.PI / 12;
      const voussoir = block(Math.cos(angle) * 2.45, 2.3 + Math.sin(angle) * 2.45, -4.5, 0.63, 0.88, 1.15, trim);
      voussoir.rotation.z = angle - Math.PI / 2;
    }
    for (const x of [-7, -4, 4, 7]) {
      block(x, 2.95, -4.5, 0.6, 0.55, 1.05, trim);
    }
    for (const x of [-8.5, 8.5]) {
      block(x, 0.55, 1.5, 0.7, 1.1, 13);
    }
    for (const [x, z, h] of [[-10,-14,10], [-5,-19,15], [3,-18,12], [10,-14,16]]) {
      block(x, h / 2, z, 3.8, h, 4.2);
      block(x, h + 0.1, z, 4.2, 0.5, 4.6, trim);
    }
    const banner = new THREE.MeshStandardMaterial({
      color: 3558224,
      roughness: 1,
      side: THREE.DoubleSide
    });
    for (const x of [-4, 4]) {
      block(x, 1.6, -3.94, 0.65, 1.65, 0.04, banner);
    }
    const coal = new THREE.MeshStandardMaterial({
      color: 5383963,
      emissive: 15039537,
      emissiveIntensity: 2
    });
    for (let i = 0; i < 7; i++) {
      const ember = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 0), coal);
      ember.position.set(-3.5 + Math.cos(i) * 0.22, 0.09, 0.9 + Math.sin(i) * 0.22);
      this.scene.add(ember);
    }
    this.fire = new THREE.PointLight(16757099, 10, 7);
    this.fire.position.set(-3.5, 0.6, 0.9);
    this.scene.add(this.fire);
  }
  load(definition) {
    this.effects.clear();
    this.lastClock = 0;
    disposeGroup(this.castGroup);
    this.cast.clear();
    this.definition = definition;
    this.action = null;
    this.blackout = false;
    for (const [id, character] of Object.entries(definition.characters)) {
      const rig = createCharacter(character, definition.characters[character.lookAt]);
      this.cast.set(id, rig);
      this.castGroup.add(rig.root);
    }
    this.camera.fov = definition.camera.fov;
  }
  startAction(action, clock) {
    const rig = this.cast.get(action.character);
    this.action = { ...action, start: clock, origin: rig.root.position.clone(), rotation: rig.root.rotation.y };
    if (action.type === 'exit') {
      rig.root.rotation.y = Math.atan2(action.destination[0] - rig.root.position.x, action.destination[2] - rig.root.position.z);
    }
  }
  get actionDuration() {
    return this.action?.duration ?? 0;
  }
  render(clock, speaker) {
    const replacement = this.action?.type === 'collapseReplace' ? this.action : null;
    const elapsed = replacement ? Math.max(0, clock - replacement.start) : 0;
    this.blackout = !!replacement && elapsed >= replacement.fallDuration
      && elapsed < replacement.fallDuration + replacement.blackoutDuration;
    if (replacement && elapsed >= replacement.fallDuration && !replacement.replaced) {
      const previous = this.cast.get(replacement.character);
      this.castGroup.remove(previous.root);
      disposeGroup(previous.root);
      const definition = { ...this.definition.characters[replacement.character], model: replacement.model, name: replacement.name, pose: 'standing' };
      const rig = createCharacter(definition, this.definition.characters[definition.lookAt]);
      this.cast.set(replacement.character, rig);
      this.castGroup.add(rig.root);
      replacement.replaced = true;
    }
    const width = this.renderer.domElement.clientWidth || innerWidth;
    const height = this.renderer.domElement.clientHeight || innerHeight;
    const aspect = width / height;
    const {position, target} = this.definition.camera;
    const focus = new THREE.Vector3(...target);
    const fit = Math.max(1, 0.98 / aspect);
    this.camera.position.fromArray(position).sub(focus).multiplyScalar(fit).add(focus);
    this.camera.aspect = aspect;
    this.camera.lookAt(focus);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    for (const [id, character] of this.cast) {
      const action = this.action?.character === id ? this.action : null;
      const progress = action ? THREE.MathUtils.clamp((clock - action.start) / action.duration, 0, 1) : 0;
      character.update(clock, id === speaker, {
        walking: action?.type === 'exit' && progress < 1,
        standing: action?.type === 'standWarp' ? THREE.MathUtils.smoothstep(progress, 0, 0.42) : 0
      });
      if (action?.type === 'standWarp') {
        if (progress >= 0.42 && !action.charged) {
          action.charged = true;
          this.effects.portal(character.root.position.x, character.root.position.z, 0xc49dff, 1.2);
        }
        if (progress >= 0.65 && !action.warped) {
          action.warped = true;
          this.effects.portal(character.root.position.x, character.root.position.z, 0xc49dff, 1.2);
        }
        character.root.visible = progress < 0.65;
      }
      if (action?.type === 'exit') {
        character.root.position.lerpVectors(action.origin, new THREE.Vector3(...action.destination), progress);
        character.root.visible = progress < 1;
      } else if (action?.type === 'collapse' || (action?.type === 'collapseReplace' && !action.replaced)) {
        const fall = action.type === 'collapseReplace'
          ? THREE.MathUtils.smoothstep(clock - action.start, 0, action.fallDuration * 0.8)
          : THREE.MathUtils.smoothstep(progress, 0, 0.7);
        character.root.rotation.z = -Math.PI / 2 * fall;
        character.root.position.y = 0.3 * fall;
      }
    }
    this.effects.update(Math.max(0, clock - this.lastClock));
    this.lastClock = clock;
    this.fire.intensity = 9 + Math.sin(clock * 9) * 0.65;
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, width, height);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
  }
  project(id, height = 2.2) {
    const character = this.cast.get(id);
    const point = character.root.position.clone().add(new THREE.Vector3(0, height, 0)).project(this.camera);
    return {
      x: (point.x + 1) * innerWidth / 2,
      y: (1 - point.y) * innerHeight / 2,
      visible: character.root.visible && point.z > -1 && point.z < 1
    };
  }
}
