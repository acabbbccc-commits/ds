import * as THREE from 'three';
import {
  smooth,
  lerp,
  clamp
} from '../core/math.js';
import {
  attachArmor,
  attachWeapon,
  attachShield,
  attachRanged,
  disposeSlot
} from './equipment-models.js';
import { WEAPONS } from '../data/weapons.js';
import {
  validateActorEquipment,
  validateExecution,
  resolveMotion
} from '../combat/equipment-validation.js';
import { poseBlackKnight } from './black-knight-motion.js';
import { poseKnight } from './knight-motion.js';
import { attackSweep } from '../combat/attack-motion.js';
const boxGeo = new THREE.BoxGeometry(1, 1, 1);

function part(parent, material, size, position) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
  mesh.scale.set(...size);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function joint(parent, position) {
  const jointGroup = new THREE.Group();
  jointGroup.position.set(...position);
  parent.add(jointGroup);
  return jointGroup;
}

function mat(color, metalness = 0.1) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.68,
    metalness,
    flatShading: true
  });
}

export class Rig {
  constructor(actor) {
    this.actor = actor;
    this.root = new THREE.Group();
    this.root.userData.actor = actor;
    this.body = joint(this.root, [0, 0.95, 0]);
    this.spine = joint(this.body, [0, 0.12, 0]);
    this.head = joint(this.spine, [0, 0.53, 0]);
    this.rArm = joint(this.spine, [-0.34, 0.38, 0]);
    this.lArm = joint(this.spine, [0.34, 0.38, 0]);
    this.rElbow = joint(this.rArm, [0, -0.35, 0]);
    this.lElbow = joint(this.lArm, [0, -0.35, 0]);
    this.rHand = joint(this.rElbow, [0, -0.3, 0]);
    this.lHand = joint(this.lElbow, [0, -0.3, 0]);
    this.rLeg = joint(this.body, [-0.16, -0.12, 0]);
    this.lLeg = joint(this.body, [0.16, -0.12, 0]);
    this.rKnee = joint(this.rLeg, [0, -0.38, 0]);
    this.lKnee = joint(this.lLeg, [0, -0.38, 0]);
    this.weapon = joint(this.rHand, [0, 0, 0]);
    this.shield = joint(this.lHand, [0.08, 0.1, 0.14]);
    this.shieldBack = joint(this.spine, [0, 0.18, -0.25]);
    this.flask = joint(this.rHand, [0, -0.02, 0.02]);
    part(this.flask, mat(12160562, 0.3), [0.13, 0.18, 0.11], [0, 0, 0]);
    part(this.flask, mat(11974306), [0.07, 0.08, 0.07], [0, 0.12, 0]);
    this.flask.visible = false;
    this.slots = {};
    this.setEquipment();
    for (const key of [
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
        'lKnee',
        'weapon',
        'shield'
      ]) {
      this[key].name = `${ actor.type }_${ key }`;
    }
  }
  setEquipment() {
    const actorState = this.actor;
    validateActorEquipment(actorState, { phase: 'equip' });
    const next = {
      armor: actorState.armorSet || 'knight',
      weapon: actorState.weapon,
      shield: actorState.shield,
      ranged: actorState.rangedModel || null
    };
    for (const [slot, id] of Object.entries(next)) {
      if (this.slots[slot]?.id !== id) {
        const builders = {
          armor: attachArmor,
          weapon: attachWeapon,
          shield: attachShield,
          ranged: attachRanged
        };
        const groups = builders[slot](this, id);
        if (this.slots[slot]) {
          disposeSlot(this.slots[slot].groups);
        }
        this.slots[slot] = {
          id,
          groups
        };
      }
    }
    this.weaponType = actorState.weapon;
    this.knightModel = actorState.rangedModel ? {
      family: WEAPONS[actorState.weapon].poseProfile.startsWith('silver') ? 'silver' : 'balder',
      scale: 1
    } : null;
  }
  buildBasicWeapon(type, parent) {
    const weapon = this.weapon;
    this.weapon = parent;
    const steel = mat(12633794, 0.85);
    const edge = mat(14736848, 0.8);
    const leather = mat(3747621);
    const brass = mat(9402706, 0.6);
    const spear = type === 'spear';
    const great = type === 'greatsword';
    const dagger = type === 'dagger';
    part(this.weapon, leather, [
      0.07,
      0.07,
      spear ? 1.7 : 0.25
    ], [
      0,
      0,
      spear ? 0.34 : 0.06
    ]);
    if (spear) {
      part(this.weapon, steel, [0.11, 0.045, 0.42], [0, 0, 1.32]);
      part(this.weapon, brass, [0.15, 0.07, 0.08], [0, 0, 1.08]);
    } else if (type === 'axe') {
      part(this.weapon, steel, [0.45, 0.12, 0.32], [-0.1, 0, 0.74]);
      part(this.weapon, edge, [0.08, 0.14, 0.37], [-0.31, 0, 0.74]);
    } else if (type === 'mace') {
      part(this.weapon, steel, [0.08, 0.08, 0.72], [0, 0, 0.34]);
      const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.19, 0), steel);
      head.position.z = 0.77;
      this.weapon.add(head);
    } else {
      const length = great ? 1.55 : dagger ? 0.48 : 1;
      part(this.weapon, steel, [
        great ? 0.14 : 0.085,
        0.038,
        length
      ], [
        0,
        0,
        0.22 + length / 2
      ]);
      part(this.weapon, edge, [0.025, 0.045, length], [
        0.045,
        0,
        0.22 + length / 2
      ]);
      part(this.weapon, brass, [0.31, 0.07, 0.075], [0, 0, 0.2]);
      part(this.weapon, brass, [0.1, 0.09, 0.1], [0, 0, -0.1]);
      if (type === 'curved') {
        this.weapon.rotation.y = 0.08;
      }
    }
    this.weapon = weapon;
  }
  update(deltaTime, clock) {
    const actorState = this.actor;
    this.setEquipment();
    this.root.position.set(actorState.x, actorState.y + (actorState.visualJump || 0), actorState.z);
    this.root.rotation.y = actorState.angle;
    const joints = [
      this.body,
      this.spine,
      this.head,
      this.rArm,
      this.lArm,
      this.rElbow,
      this.lElbow,
      this.rLeg,
      this.lLeg,
      this.rKnee,
      this.lKnee
    ];
    for (const j of joints) {
      j.rotation.set(0, 0, 0);
    }
    this.body.position.set(0, 0.95, 0);
    this.rHand.rotation.set(0, 0, 0);
    this.lHand.rotation.set(0, 0, 0);
    this.rHand.add(this.weapon);
    this.weapon.position.set(0, 0, 0);
    this.weapon.rotation.set(-0.45, 0, 0);
    this.weapon.scale.setScalar(1);
    this.knightMelee.scale.setScalar(1);
    this.knightMelee.visible = true;
    this.rArm.rotation.set(-0.18, 0, -0.1);
    this.rElbow.rotation.x = -0.25;
    this.lArm.rotation.set(-0.13, 0, 0.1);
    this.lElbow.rotation.x = -0.35;
    const breath = Math.sin(clock * 2.4 + actorState.id) * 0.012;
    this.spine.rotation.x = 0.05 + breath;
    this.body.position.y += breath;
    if (actorState.stamina < 1) {
      this.spine.rotation.x = 0.2;
    }
    if (actorState.speed > 0.1 && ['idle', 'guard'].includes(actorState.state)) {
      const phase = actorState.walkPhase;
      const amp = Math.min(0.75, actorState.speed * 0.18);
      this.rLeg.rotation.x = Math.sin(phase) * amp;
      this.lLeg.rotation.x = -Math.sin(phase) * amp;
      this.rKnee.rotation.x = Math.max(0, -Math.sin(phase)) * 0.75;
      this.lKnee.rotation.x = Math.max(0, Math.sin(phase)) * 0.75;
      this.body.position.y += Math.abs(Math.cos(phase)) * 0.035;
      this.spine.rotation.y = Math.sin(phase) * 0.07;
      this.rArm.rotation.x -= Math.sin(phase) * 0.12;
      this.lArm.rotation.x += Math.sin(phase) * 0.12;
    }
    if (actorState.twoHand) {
      this.lArm.rotation.set(-1.05, -0.7, -0.45);
      this.lElbow.rotation.set(-0.8, 0, 0);
      this.rArm.rotation.x = -0.65;
      this.rElbow.rotation.x = -0.6;
      this.weapon.rotation.x = -0.4;
      this.spine.rotation.x = 0.13;
    }
    this.shield.visible = actorState.hasShield && !['cast', 'item'].includes(actorState.state);
    this.shield.scale.set(actorState.shield === 'tower' ? 1.3 : actorState.shield === 'cracked' ? 0.7 : 1, actorState.shield === 'tower' ? 1.5 : actorState.shield === 'cracked' ? 0.7 : 1, 1);
    this.flask.visible = actorState.state === 'heal';
    if (actorState.twoHand) {
      this.shieldBack.add(this.shield);
      this.shield.position.set(0, 0, 0);
      this.shield.rotation.set(0, Math.PI, 0);
    } else {
      this.lHand.add(this.shield);
      this.shield.position.set(0.08, 0.1, 0.14);
      this.shield.rotation.set(0, 0, 0);
    }
    if (actorState.guard || actorState.blockRecoil > 0) {
      const recoil = (actorState.blockRecoil || 0) * 0.9;
      this.lArm.rotation.set(-0.98 + recoil, -0.15, 0.08);
      this.lElbow.rotation.x = -0.55;
      this.spine.rotation.y = -0.14;
      this.spine.rotation.x = 0.11;
      this.rLeg.rotation.x = 0.12;
      this.lLeg.rotation.x = -0.16;
      if (actorState.twoHand) {
        this.rArm.rotation.x = -1.2;
        this.weapon.rotation.z = 1.2;
      }
    }
    const actionTime = actorState.time;
    const actionData = actorState.data;
    if (actorState.state === 'roll') {
      const p = clamp(actionTime / actorState.duration, 0, 1);
      const spin = smooth(Math.min(p / 0.72, 1));
      const local = Math.atan2(actionData.dir.x, actionData.dir.z) - actorState.angle;
      this.body.rotation.y = local;
      this.body.rotation.x = spin * Math.PI * 2;
      const heavy = actionData.rc === 'heavy';
      const light = actionData.rc === 'light';
      this.body.rotation.z = light ? 0 : Math.sin(spin * Math.PI * 2) * (heavy ? 0.35 : 0.2);
      this.body.position.y = (heavy ? 0.58 : light ? 0.86 : 0.7) - Math.sin(p * Math.PI) * (heavy ? 0.3 : light ? 0.14 : 0.26);
      this.body.position.z = 0.08;
      if (light) {
        this.body.position.y += Math.sin(p * Math.PI) * (actionData.ninja ? 0.65 : 0.22);
      }
      if (actionData.ninja) {
        this.body.rotation.z = Math.sin(p * Math.PI) * 0.3;
        this.lLeg.rotation.x = -1.7;
      }
      this.rArm.rotation.x = -1.1;
      this.lArm.rotation.x = -1.1;
      this.rElbow.rotation.x = -1.6;
      this.lElbow.rotation.x = -1.6;
      this.rLeg.rotation.x = -1.25;
      this.lLeg.rotation.x = -1.1;
      this.rKnee.rotation.x = 1.9;
      this.lKnee.rotation.x = 1.9;
      this.spine.rotation.x = 0.45;
      if (p > 0.72) {
        const stand = smooth((p - 0.72) / 0.28);
        this.rLeg.rotation.x *= 1 - stand;
        this.lLeg.rotation.x *= 1 - stand;
        this.rKnee.rotation.x *= 1 - stand;
        this.lKnee.rotation.x *= 1 - stand;
        this.spine.rotation.x *= 1 - stand;
      }
    } else if (actorState.state === 'backstep') {
      this.spine.rotation.x = 0.22;
      this.body.position.y += Math.sin(actionTime / actorState.duration * Math.PI) * 0.13;
      this.rLeg.rotation.x = -0.5 * Math.sin(actionTime / actorState.duration * Math.PI);
    } else if (['stagger', 'guardbreak', 'parried', 'recoil'].includes(actorState.state)) {
      const weaponDefinition = Math.sin(clamp(actionTime / actorState.duration, 0, 1) * Math.PI) * 0.7;
      this.spine.rotation.x = -weaponDefinition;
      this.head.rotation.x = -weaponDefinition * 0.5;
      this.rArm.rotation.z = -weaponDefinition * 0.7;
      this.lArm.rotation.z = weaponDefinition * 1.5;
      this.lArm.rotation.x = -0.5;
      this.rKnee.rotation.x = weaponDefinition * 0.6;
    } else if (actorState.state === 'kick') {
      const p = Math.sin(clamp(actionTime / 0.6, 0, 1) * Math.PI);
      this.lLeg.rotation.x = -1.3 * p;
      this.lKnee.rotation.x = 0.8 * (1 - p);
      this.spine.rotation.x = -0.2 * p;
    } else if (actorState.state === 'critical') {
      const stab = smooth((actionTime - 0.48) / 0.28) * (1 - smooth((actionTime - 1.35) / 0.45));
      this.rArm.rotation.x = lerp(-0.5, -1.5, stab);
      this.rElbow.rotation.x = lerp(-1.2, -0.1, stab);
      this.spine.rotation.x = 0.2 * stab;
      this.weapon.rotation.x = 0;
      this.body.position.z = stab * 0.18;
    } else if (actorState.state === 'victim') {
      this.spine.rotation.x = actionTime < 1.3 ? 0.45 : -0.5 * smooth((actionTime - 1.3) / 0.4);
      this.body.position.y -= smooth((actionTime - 1.5) / 0.7) * 0.55;
      this.rKnee.rotation.x = 0.8;
      this.lKnee.rotation.x = 0.8;
    } else if (actorState.state === 'heal') {
      this.rArm.rotation.x = -1.9;
      this.rElbow.rotation.x = -1.25;
      this.head.rotation.x = -0.3;
      this.weapon.visible = false;
    } else if (actorState.state === 'item') {
      const p = Math.sin(clamp(actionTime / actorState.duration, 0, 1) * Math.PI);
      this.lArm.rotation.x = -1.6 * p;
      this.lElbow.rotation.x = -1.3 * p;
      this.spine.rotation.x = 0.13;
    } else if (actorState.state === 'cast') {
      const p = smooth(actionTime / 0.65) * (1 - smooth((actionTime - 1.2) / 0.6));
      this.lArm.rotation.x = -1.6 * p;
      this.lElbow.rotation.x = -0.35 * p;
      this.lArm.rotation.y = -0.3 * p;
      this.spine.rotation.x = -0.1 * p;
    } else if (actorState.state === 'parry') {
      const p = smooth(actionTime / 0.25) * (1 - smooth((actionTime - 0.3) / 0.5));
      this.lArm.rotation.set(-0.95, -1.5 * p, 0.35 * p);
      this.lElbow.rotation.x = -0.45;
      this.spine.rotation.y = -0.3 * p;
    } else if (actorState.state === 'dead') {
      const p = smooth(actionTime / 1.2);
      this.body.rotation.x = -p * 1.55;
      this.body.rotation.z = p * 0.3;
      this.body.position.y = 0.95 - p * 0.7;
      this.rArm.rotation.z = -p * 0.8;
      this.lArm.rotation.z = p * 0.6;
    }
    this.weapon.visible = actorState.state !== 'heal';
    if (actorState.state !== 'attack' && actorState.state !== 'roll' && actorState.state !== 'dead') {
      let direction = new THREE.Vector3(0.03, actorState.weapon === 'spear' ? 0.35 : 0.92, actorState.weapon === 'spear' ? 0.94 : 0.38);
      if (actorState.state === 'attack') {
        const swing = smooth((actionTime - actionData.windup) / Math.max(0.001, actionData.active));
        const recover = smooth((actionTime - actionData.windup - actionData.active) / Math.max(0.001, actionData.recovery));
        if (actionData.motion === 'thrust') {
          direction.set(0, 0.02, 1);
        } else if (actionData.motion === 'slash') {
          const arc = (actionData.combo === 0 ? 1 : -1) * lerp(1.3, -1.3, swing);
          direction.set(Math.sin(arc), 0.08, Math.cos(arc));
        } else {
          const arc = lerp(0.05, 2.95, swing);
          direction.set(0, Math.cos(arc), Math.sin(arc));
        }
        direction.lerp(new THREE.Vector3(0.03, 0.92, 0.38), recover).normalize();
      } else if (actorState.state === 'critical') {
        direction.set(0, 0, 1);
      } else if (actorState.guard && actorState.twoHand) {
        direction.set(0.9, 0.3, 0.3);
      }
      this.aimWeapon(direction);
    }
    if (actorState.state === 'attack') {
      validateExecution(actorState, { phase: 'render' });
      resolveMotion(actorState.data, actorState.time, {
        actor: actorState,
        phase: 'render'
      })(this, clock);
    } else if (WEAPONS[actorState.weapon].poseProfile === 'blackKnight') {
      poseBlackKnight(this, clock);
    } else if (WEAPONS[actorState.weapon].poseProfile !== 'basic' || actorState.rangedModel) {
      poseKnight(this, clock);
    }
    const color = actorState.buff === 'fire' ? 14440978 : actorState.buff === 'lightning' ? 11065855 : actorState.buff === 'magic' ? 2391259 : 0;
    for (const m of this.weapon.children) {
      if (m.isMesh && m.material.metalness > 0.5) {
        m.material.emissive.setHex(color);
        m.material.emissiveIntensity = actorState.buff === 'none' ? 0 : 0.45;
      }
    }
    this.armor.emissive.setHex(actorState.ironTimer > 0 ? 1645592 : actorState.defenseBuff > 0 ? 1189702 : 0);
    this.armor.emissiveIntensity = 0.25;
    if (actorState.state === 'parried' && actorState.data.counterAttacker) {
      const caught = smooth(actionTime / 0.18);
      this.spine.rotation.x = 0.2 * caught;
      this.head.rotation.x = 0.18 * caught;
      this.lArm.rotation.set(-0.7, 0, 0.5 * caught);
      this.rArm.rotation.set(-0.4, 0, -0.4 * caught);
    }
    if ((actorState.twoHand || actorState.state === 'stance') && actorState.state !== 'heal' && actorState.state !== 'roll' && actorState.state !== 'dead') {
      this.solveOffhand(actorState.state === 'stance' ? actorState.twoHand ? smooth(actionTime / actorState.duration) : 1 - smooth(actionTime / actorState.duration) : 1);
    }
    if (actorState.hasShield && !actorState.twoHand && (actorState.guard || (actorState.blockRecoil || 0) > 0 && ['idle', 'guard'].includes(actorState.state))) {
      this.poseShieldGuard();
    }
    if (this.tabard) {
      this.tabard.rotation.x = -this.rLeg.rotation.x * 0.2;
    }
    if (this.cape) {
      this.cape.rotation.x = 0.12 + Math.sin(clock * 2.4 + actorState.id) * 0.025 + Math.abs(this.spine.rotation.y) * 0.12 + actorState.speed * 0.035;
      this.cape.rotation.z = Math.sin(clock * 2) * 0.03;
    }
  }
  poseBasicAttack(preload = false) {
    const actorState = this.actor;
    const actionTime = actorState.time;
    const actionData = actorState.data;
    const wind = smooth(actionTime / Math.max(0.001, actionData.windup));
    const swing = smooth((actionTime - actionData.windup) / Math.max(0.001, actionData.active));
    const recover = smooth((actionTime - actionData.windup - actionData.active) / Math.max(0.001, actionData.recovery));
    const weight = 1 - recover;
    const alternate = actionData.combo === 1 ? -1 : 1;
    if (actionData.motion === 'slash') {
      this.spine.rotation.y = lerp(-0.75 * alternate, 1.05 * alternate, swing) * wind * weight;
      this.rArm.rotation.set(lerp(-1.15, -0.7, swing) * wind * weight, lerp(-1.25 * alternate, 1.35 * alternate, swing) * wind * weight, lerp(-0.4, 0.65, swing) * wind * weight);
      this.rElbow.rotation.x = lerp(-1.5, -0.18, swing) * wind * weight;
      this.weapon.rotation.x = lerp(-0.25, 0.15, swing);
      this.weapon.rotation.y = lerp(-0.9 * alternate, 0.8 * alternate, swing) * weight;
    } else if (actionData.motion === 'thrust') {
      this.spine.rotation.y = lerp(-0.5, 0.3, swing) * wind * weight;
      this.spine.rotation.x = 0.12 + swing * 0.18 * weight;
      this.rArm.rotation.set(lerp(-0.5, -1.55, swing) * wind * weight, -0.15 * weight, 0);
      this.rElbow.rotation.x = lerp(-1.5, -0.05, swing) * wind * weight;
      this.weapon.rotation.x = 0.04;
    } else {
      this.rArm.rotation.set(lerp(-2.8, -0.7, swing) * wind * weight, 0, -0.12);
      this.rElbow.rotation.x = lerp(-0.7, -0.2, swing) * wind * weight;
      this.spine.rotation.x = lerp(-0.25, 0.65, swing) * wind * weight;
      this.weapon.rotation.x = -0.1;
    }
    this.rLeg.rotation.x = -0.3 * wind * weight;
    this.lLeg.rotation.x = 0.25 * wind * weight;
    this.rKnee.rotation.x = 0.22 * wind * weight;
    this.body.position.y -= 0.08 * wind * weight;
    if (actorState.twoHand) {
      this.lArm.rotation.x = this.rArm.rotation.x + 0.05;
      this.lArm.rotation.y = this.rArm.rotation.y - 0.65;
      this.lElbow.rotation.x = this.rElbow.rotation.x - 0.25;
    }
    const direction = new THREE.Vector3();
    if (actionData.motion === 'thrust') {
      direction.set(0, 0.02, 1);
    } else if (actionData.motion === 'slash') {
      const arc = preload ? (actionData.combo === 0 ? 1 : -1) * lerp(1.3, -1.3, swing) : attackSweep(actionData, actionTime);
      direction.set(Math.sin(arc), 0.08, Math.cos(arc));
    } else {
      const arc = lerp(0.05, 2.95, swing);
      direction.set(0, Math.cos(arc), Math.sin(arc));
    }
    this.aimWeapon(direction.lerp(new THREE.Vector3(0.03, 0.92, 0.38), recover).normalize());
  }
  poseShieldGuard() {
    const recoil = clamp((this.actor.blockRecoil || 0) / 0.25, 0, 1);
    this.solveLeftArm(new THREE.Vector3(0.12, 0.16 + recoil * 0.025, 0.43 - recoil * 0.1), new THREE.Vector3(0.65, -0.65, -0.15));
    this.root.updateMatrixWorld(true);
    const facing = this.root.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.06 - recoil * 0.12, -0.1, -0.05)));
    this.shield.quaternion.copy(this.lHand.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(facing));
    this.shield.position.copy(new THREE.Vector3(0.06, 0.09, 0.12).multiply(this.shield.scale).applyQuaternion(this.shield.quaternion));
  }
  solveOffhand(weight = 1) {
    this.root.updateMatrixWorld(true);
    const orientation = this.weapon.getWorldQuaternion(new THREE.Quaternion());
    const target = this.spine.worldToLocal(this.rHand.getWorldPosition(new THREE.Vector3()));
    const offhand = this.spine.worldToLocal(this.weapon.localToWorld(new THREE.Vector3(...WEAPONS[this.actor.weapon].grip.offhand)));
    const offset = offhand.sub(target);
    const leftCenter = this.lArm.position.clone().sub(offset);
    const rightCenter = this.rArm.position;
    for (let i = 0; i < 8; i++) {
      for (const center of [rightCenter, leftCenter]) {
        const delta = target.clone().sub(center);
        if (delta.length() > 0.645) {
          target.copy(center).add(delta.setLength(0.645));
        }
      }
    }
    const pole = this.spine.worldToLocal(this.rElbow.getWorldPosition(new THREE.Vector3())).sub(rightCenter);
    this.solveArm('r', target, pole, weight);
    this.root.updateMatrixWorld(true);
    this.weapon.quaternion.copy(this.weapon.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(orientation));
    this.root.updateMatrixWorld(true);
    const grip = this.spine.worldToLocal(this.weapon.localToWorld(new THREE.Vector3(...WEAPONS[this.actor.weapon].grip.offhand)));
    this.solveLeftArm(grip, new THREE.Vector3(0, -0.3, -1), weight);
  }
  solveLeftArm(target, poleDirection, weight = 1) {
    this.solveArm('l', target, poleDirection, weight);
  }
  solveArm(side, target, poleDirection, weight = 1) {
    const arm = this[`${ side }Arm`];
    const forearm = this[`${ side }Elbow`];
    const start = arm.position.clone();
    const delta = target.clone().sub(start);
    const dist = Math.min(0.645, Math.max(0.06, delta.length()));
    const dir = delta.normalize();
    const along = (0.35 * 0.35 - 0.3 * 0.3 + dist * dist) / (2 * dist);
    const height = Math.sqrt(Math.max(0, 0.35 * 0.35 - along * along));
    let pole = poleDirection.clone().addScaledVector(dir, -poleDirection.dot(dir));
    if (pole.lengthSq() < 1e-8) {
      pole = Math.abs(dir.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
      pole.addScaledVector(dir, -pole.dot(dir));
    }
    pole.normalize();
    const elbow = start.clone().addScaledVector(dir, along).addScaledVector(pole, height);
    const originalArm = arm.quaternion.clone();
    const originalElbow = forearm.quaternion.clone();
    arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), elbow.clone().sub(start).normalize());
    const localDir = target.clone().sub(elbow).normalize().applyQuaternion(arm.quaternion.clone().invert());
    forearm.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), localDir);
    arm.quaternion.slerpQuaternions(originalArm, arm.quaternion.clone(), weight);
    forearm.quaternion.slerpQuaternions(originalElbow, forearm.quaternion.clone(), weight);
  }
  dispose() {
    const geos = new Set();
    const mats = new Set();
    const textures = new Set();
    this.root.traverse(o => {
      if (o.geometry && o.geometry !== boxGeo) {
        geos.add(o.geometry);
      }
      if (o.material) {
        for (const m of [o.material].flat()) {
          mats.add(m);
          if (m.map) {
            textures.add(m.map);
          }
        }
      }
    });
    for (const g of geos) {
      g.dispose();
    }
    for (const m of mats) {
      m.dispose();
    }
    for (const actionTime of textures) {
      actionTime.dispose();
    }
  }
  aimWeapon(direction) {
    this.root.updateMatrixWorld(true);
    direction.applyQuaternion(this.root.getWorldQuaternion(new THREE.Quaternion()));
    direction.applyQuaternion(this.weapon.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
    this.weapon.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction.normalize());
  }
}
