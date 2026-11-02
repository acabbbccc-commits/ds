import * as THREE from 'three';
import { createWitchModel } from '../boss.js';
import { createWitch2Model } from '../models/witch2.js';

function material(color, metalness = 0) {
  return new THREE.MeshStandardMaterial({
    color,
    metalness,
    roughness: 0.78,
    flatShading: true
  });
}

function box(parent, size, position, surface) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), surface);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function joint(parent, position) {
  const group = new THREE.Group();
  group.position.set(...position);
  parent.add(group);
  return group;
}

export function createCharacter(definition, target) {
  if (definition.model === 'witch' || definition.model === 'witch2') {
    const factory = definition.model === 'witch2' ? createWitch2Model : createWitchModel;
    const root = factory({ THREE });
    root.position.fromArray(definition.position);
    root.rotation.y = Math.atan2(target.position[0] - definition.position[0], target.position[2] - definition.position[2]);
    return {
      root,
      update(clock, speaking, motion = {}) {
        root.userData.updateCutscene(clock, speaking, definition.pose === 'kneeling' ? 1 - (motion.standing ?? 0) : 0);
      }
    };
  }
  const black = definition.model === 'blackKnight';
  const kneeling = definition.pose === 'kneeling';
  const hollow = definition.model === 'hollowSoldier';
  const root = new THREE.Group();
  root.position.set(...definition.position);
  root.rotation.y = Math.atan2(target.position[0] - definition.position[0], target.position[2] - definition.position[2]);
  const steel = material(black ? 0x202329 : hollow ? 7432529 : 9215133, 0.65);
  const edge = material(black ? 0x777064 : hollow ? 10259560 : 12700875, 0.6);
  const cloth = material(black ? 0x29201e : hollow ? 4932147 : 3427669);
  const leather = material(3353638);
  const skin = material(hollow ? 9077351 : 11967358);
  const dark = material(1383451);
  const gold = material(10322771, 0.5);
  const body = joint(root, [0, 1.03, 0]);
  box(body, [0.49, 0.57, 0.29], [0, 0.16, 0], cloth);
  box(body, [0.52, 0.37, 0.32], [0, 0.24, 0.02], steel);
  box(body, [0.55, 0.07, 0.34], [0, -0.04, 0], leather);
  box(body, [0.1, 0.085, 0.035], [0, -0.035, 0.185], gold);
  box(body, [0.24, 0.33, 0.3], [-0.15, -0.2, 0], cloth).rotation.z = -0.12;
  box(body, [0.24, 0.33, 0.3], [0.15, -0.2, 0], cloth).rotation.z = 0.12;
  const head = joint(body, [0, 0.63, 0]);
  box(head, [0.15, 0.15, 0.15], [0, -0.12, 0], skin);
  box(head, [0.28, 0.32, 0.26], [0, 0.055, 0.01], hollow ? skin : steel);
  if (hollow) {
    box(head, [0.33, 0.1, 0.29], [0, 0.21, -0.015], steel).rotation.z = -0.09;
    box(head, [0.31, 0.21, 0.08], [0, 0.1, -0.12], steel);
    for (const x of [-0.075, 0.075]) {
      box(head, [0.065, 0.045, 0.025], [x, 0.075, 0.15], dark);
    }
    box(head, [0.12, 0.025, 0.025], [0, -0.025, 0.155], dark);
    box(head, [0.04, 0.075, 0.05], [0, 0.025, 0.16], skin);
    box(body, [0.1, 0.37, 0.03], [-0.13, 0.22, 0.195], leather).rotation.z = -0.32;
  } else {
    box(head, [0.29, 0.07, 0.035], [0, 0.1, 0.16], dark);
    box(head, [0.025, 0.28, 0.045], [0, 0.04, 0.185], edge);
    box(head, [0.32, 0.035, 0.29], [0, 0.22, 0], edge);
    box(body, [0.035, 0.3, 0.025], [0, 0.26, 0.195], edge);
    const cape = box(body, [0.46, 0.83, 0.045], [0, -0.02, -0.22], cloth);
    cape.rotation.x = -0.12;
  }
  if (black) {
    for (const side of [-1, 1]) {
      const horn = box(head, [0.065, 0.36, 0.08], [side * 0.2, 0.3, -0.03], edge);
      horn.rotation.z = -side * 0.4;
    }
  }
  const arms = [];
  const legs = [];
  const knees = [];
  for (const side of [-1, 1]) {
    const arm = joint(body, [
      side * 0.36,
      0.43,
      0
    ]);
    box(arm, [0.26, 0.18, 0.31], [0, -0.035, 0], steel);
    box(arm, [0.15, 0.31, 0.17], [0, -0.23, 0], hollow ? skin : cloth);
    const forearm = joint(arm, [0, -0.38, 0]);
    forearm.rotation.x = -0.15;
    box(forearm, [0.18, 0.24, 0.2], [0, -0.11, 0.015], steel);
    box(forearm, [0.14, 0.13, 0.16], [0, -0.29, 0.02], hollow ? skin : leather);
    arm.rotation.z = side * 0.1;
    arms.push(arm);
    const leg = joint(root, [
      side * 0.16,
      0.83,
      0
    ]);
    legs.push(leg);
    box(leg, [0.2, 0.34, 0.23], [0, -0.15, 0], cloth);
    box(leg, [0.22, 0.13, 0.25], [0, -0.32, 0.035], steel);
    const knee = joint(leg, [0, -0.34, 0]);
    knees.push(knee);
    box(knee, [0.18, 0.3, 0.21], [0, -0.17, 0], hollow ? leather : steel);
    box(knee, [0.22, 0.14, 0.36], [0, -0.41, 0.075], leather);
  }
  return {
    root,
    update(clock, speaking, motion = {}) {
      const kneel = kneeling ? 1 - (motion.standing ?? 0) : 0;
      const walk = motion.walking ? Math.sin(clock * 10) * 0.45 : 0;
      for (const [index, leg] of legs.entries()) {
        leg.position.y = 0.83 - 0.35 * kneel;
        knees[index].rotation.x = kneel * (index === 0 ? 1.35 : 1.2);
        leg.rotation.x = kneel * (index === 0 ? -1.35 : 0.35) + (1 - kneel) * (index === 0 ? walk : -walk);
      }
      body.position.y = (1.03 - 0.39 * kneel) + Math.sin(clock * 2.1) * 0.009;
      body.rotation.x = hollow ? 0.065 : 0.015;
      body.rotation.x += 0.18 * kneel;
      head.rotation.x = speaking ? Math.sin(clock * 3.2) * 0.045 : 0.015;
      arms[0].rotation.x = -0.5 * kneel + (1 - kneel) * walk * 0.6;
      arms[1].rotation.x = speaking ? -0.23 - Math.sin(clock * 2.8) * 0.07 : -0.025;
    }
  };
}

export function disposeGroup(group) {
  const geometries = new Set();
  const materials = new Set();
  group.traverse(object => {
    if (object.geometry) {
      geometries.add(object.geometry);
    }
    for (const item of Array.isArray(object.material) ? object.material : [object.material]) {
      if (item) {
        materials.add(item);
      }
    }
  });
  for (const geometry of geometries) {
    geometry.dispose();
  }
  for (const surface of materials) {
    surface.dispose();
  }
  group.clear();
}
