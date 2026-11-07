import * as THREE from 'three';
import {
  WEAPONS,
  SHIELDS
} from '../data/weapons.js';
import { ARMOR_SETS } from '../data/equipment.js';
import {
  buildBlackKnightArmor,
  buildBlackKnightShield,
  buildBlackKnightSword
} from './black-knight-model.js';
import {
  buildKnightArmor,
  buildKnightShield,
  buildKnightWeapon,
  buildRanged
} from './knight-model.js';
const joints = [
  'body',
  'spine',
  'head',
  'rArm',
  'lArm',
  'rElbow',
  'lElbow',
  'rHand',
  'lHand',
  'rLeg',
  'lLeg',
  'rKnee',
  'lKnee'
];
export const MODEL_REGISTRY = {
  weapon: Object.fromEntries([
    'sword',
    'axe',
    'curved',
    'mace',
    'dagger',
    'spear',
    'greatsword',
    'blackKnight',
    'balderSword',
    'balderRapier',
    'heavyMace',
    'heavyGreatsword',
    'silverSword',
    'silverSpear'
  ].map(id => [id, attachWeapon])),
  shield: Object.fromEntries(['kite', 'cracked', 'tower', 'blackKnight', 'balder', 'buckler', 'heavy', 'silver'].map(id => [id, attachShield])),
  armor: Object.fromEntries(['knight', 'havel', 'blackKnight', 'balder', 'heavy', 'silver'].map(id => [id, attachArmor]))
};
const material = (color, metalness = 0.6) => new THREE.MeshStandardMaterial({
  color,
  metalness,
  roughness: 0.68
});

function box(parent, mat, size, pos) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
  m.position.set(...pos);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function palette(family) {
  const silver = family === 'silver';
  return {
    iron: material(silver ? 11187117 : family === 'heavy' ? 5725528 : 5001551),
    edge: material(silver ? 12957835 : 10194288),
    dark: material(1383196),
    blade: material(silver ? 14277841 : 11055791, 0.85),
    wood: material(6440235, 0)
  };
}

export function disposeSlot(groups) {
  const geos = new Set();
  const mats = new Set();
  const textures = new Set();
  for (const group of groups) {
    group.traverse(o => {
      if (o.geometry) {
        geos.add(o.geometry);
      }
      for (const m of [o.material].flat()) {
        if (m) {
          mats.add(m);
          if (m.map) {
            textures.add(m.map);
          }
        }
      }
    });
    group.removeFromParent();
  }
  for (const g of geos) {
    g.dispose();
  }
  for (const m of mats) {
    m.dispose();
  }
  for (const t of textures) {
    t.dispose();
  }
}

export function attachArmor(rig, id) {
  const set = ARMOR_SETS[id];
  const groups = [];
  const view = {
    actor: rig.actor,
    root: rig.root
  };
  for (const key of joints) {
    const group = new THREE.Group();
    group.name = `armor:${ id }:${ key }`;
    rig[key].add(group);
    groups.push(group);
    view[key] = group;
  }
  if (set.modelId === 'blackKnight') {
    buildBlackKnightArmor(view);
  } else if (['balder', 'heavy', 'silver'].includes(set.modelId)) {
    buildKnightArmor(view, set.modelId);
  } else {
    buildBasicArmor(view, set);
  }
  rig.armor = view.armor;
  rig.cape = view.cape;
  rig.tabard = view.tabard;
  return groups;
}

function buildBasicArmor(r, set) {
  const h = set.modelId === 'havel';
  const soldierHelmet = r.actor.player || r.actor.hasShield || r.actor.type === 'hollowCrossbow';
  const armor = material(r.actor.player ? set.color : ['hollow', 'torch'].includes(r.actor.type) ? 6510668 : 5594456, h ? 0.08 : 0.5);
  const cloth = material(r.actor.player ? set.cloth : 5325107, 0);
  const leather = material(3419432, 0);
  const edge = material(h ? 11183500 : 11974306);
  const dark = material(1645853, 0);
  r.armor = armor;
  box(r.body, leather, [0.38, 0.22, 0.25], [0, 0, 0]);
  box(r.spine, armor, h ? [0.69, 0.56, 0.43] : [0.53, 0.48, 0.3], [0, 0.19, 0]);
  box(r.spine, cloth, [0.44, 0.13, 0.32], [0, -0.03, 0.015]);
  box(r.spine, leather, [0.56, 0.06, 0.34], [0, -0.08, 0]);
  const helmet = new THREE.Mesh(h ? new THREE.CylinderGeometry(0.22, 0.25, 0.43, 6) : new THREE.DodecahedronGeometry(0.205), soldierHelmet ? armor : material(9402726, 0));
  helmet.scale.set(0.83, 1.13, 0.9);
  helmet.position.y = 0.08;
  r.head.add(helmet);
  if (!soldierHelmet) {
    box(r.head, dark, [0.2, 0.035, 0.025], [0, 0.12, 0.165]);
    box(r.head, dark, [0.1, 0.04, 0.023], [0, 0.005, 0.17]);
  } else {
    box(r.head, armor, h ? [0.35, 0.29, 0.19] : [0.31, 0.19, 0.16], [
      0,
      h ? 0.035 : 0.07,
      h ? 0.12 : 0.08
    ]);
  }
  if (h) {
    for (const x of [-0.09, 0, 0.09]) {
      box(r.head, dark, [0.026, 0.105, 0.015], [x, 0.09, 0.222]);
    }
    box(r.head, edge, [0.39, 0.055, 0.29], [0, 0.25, 0.04]);
  } else if (soldierHelmet) {
    box(r.head, dark, [0.265, 0.026, 0.012], [0, 0.1, 0.167]);
    box(r.head, edge, [0.023, 0.17, 0.02], [0, 0.04, 0.174]);
  }
  for (const arm of [
      r.rArm,
      r.lArm
    ]) {
    box(arm, armor, [0.21, 0.18, 0.26], [0, 0, 0]);
    box(arm, cloth, [0.14, 0.31, 0.14], [0, -0.2, 0]);
    if (h) {
      const shoulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.25), armor);
      shoulder.scale.set(1, 0.78, 1);
      shoulder.position.y = 0.03;
      arm.add(shoulder);
    }
  }
  if (h) {
    for (const x of [-0.23, 0, 0.23]) {
      box(r.spine, edge, [0.055, 0.4, 0.025], [x, 0.19, 0.23]);
    }
  }
  for (const elbow of [
      r.rElbow,
      r.lElbow
    ]) {
    box(elbow, armor, h ? [0.23, 0.29, 0.24] : [0.14, 0.27, 0.16], [0, -0.12, 0]);
    box(elbow, leather, [0.14, 0.12, 0.15], [0, -0.28, 0]);
  }
  for (const leg of [
      r.rLeg,
      r.lLeg
    ]) {
    box(leg, cloth, [0.21, 0.38, 0.24], [0, -0.19, 0]);
  }
  for (const knee of [
      r.rKnee,
      r.lKnee
    ]) {
    box(knee, armor, h ? [0.26, 0.37, 0.29] : [0.18, 0.34, 0.21], [0, -0.16, 0]);
    box(knee, leather, [0.22, 0.13, 0.35], [0, -0.35, 0.07]);
  }
  r.tabard = box(r.body, cloth, [0.34, 0.32, 0.05], [0, -0.24, -0.17]);
}

export function attachWeapon(rig, id) {
  const w = WEAPONS[id];
  const group = new THREE.Group();
  group.name = `weapon:${ id }`;
  rig.weapon.add(group);
  rig.knightMelee = group;
  if (w.modelId === 'blackKnight') {
    buildBlackKnightSword({
      weapon: group,
      blackKnightMaterials: {
        iron: material(3423040),
        rim: material(8087632),
        black: material(527118)
      }
    });
  } else if (w.poseProfile !== 'basic') {
    buildKnightWeapon(group, { family: w.poseProfile.startsWith('heavy') ? 'heavy' : w.poseProfile.startsWith('silver') ? 'silver' : 'balder' }, w.modelId, palette(w.poseProfile.startsWith('silver') ? 'silver' : 'balder'));
  } else {
    rig.buildBasicWeapon(id, group);
  }
  return [group];
}

export function attachShield(rig, id) {
  const s = SHIELDS[id];
  const group = new THREE.Group();
  group.name = `shield:${ id }`;
  rig.shield.add(group);
  if (s.modelId === 'blackKnight') {
    buildBlackKnightShield({
      shield: group,
      blackKnightMaterials: {
        iron: material(3423040),
        rim: material(8087632)
      }
    });
  } else if (['balder', 'heavy', 'silver', 'buckler'].includes(s.modelId)) {
    buildKnightShield({ shield: group }, palette(s.modelId), s.modelId);
  } else {
    const steel = material(7897216);
    const edge = material(11974306);
    const leather = material(3419432, 0);
    const shape = new THREE.Shape();
    if (id === 'cracked') {
      shape.absarc(0, 0, 0.31, 0, Math.PI * 2, false);
    } else {
      shape.moveTo(-0.31, 0.35);
      shape.lineTo(0.31, 0.35);
      shape.lineTo(0.29, -0.08);
      shape.lineTo(0, -0.48);
      shape.lineTo(-0.29, -0.08);
      shape.closePath();
    }
    const face = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, {
      depth: 0.05,
      bevelEnabled: false
    }), steel);
    face.castShadow = true;
    group.add(face);
    box(group, edge, [0.035, 0.65, 0.018], [0, 0.02, 0.061]);
    box(group, edge, [0.48, 0.035, 0.018], [0, 0.17, 0.061]);
    box(group, leather, [0.17, 0.04, 0.04], [-0.06, -0.09, -0.1]);
    for (const x of [-0.13, 0.01]) {
      box(group, leather, [0.025, 0.04, 0.1], [x, -0.09, -0.05]);
    }
  }
  return [group];
}

export function attachRanged(rig, model) {
  if (!model) {
    return [];
  }
  rig.knightRanged = new THREE.Group();
  rig.weapon.add(rig.knightRanged);
  buildRanged(rig, palette('silver'), model === 'greatbow');
  return [rig.knightRanged];
}
