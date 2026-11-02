import * as THREE from 'three';
import {
  clamp,
  lerp,
  smooth
} from '../core/math.js';
import { WEAPONS } from '../data/weapons.js';
import {
  attackFrame,
  attackSweep
} from '../combat/attack-motion.js';

function faceWeapon(rig, direction) {
  const targetRotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction.clone().normalize());
  rig.root.updateMatrixWorld(true);
  targetRotation.premultiply(rig.root.getWorldQuaternion(new THREE.Quaternion()));
  rig.weapon.quaternion.copy(rig.weapon.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(targetRotation));
}

function rightHand(rig, target) {
  const start = rig.rArm.position.clone();
  const delta = target.clone().sub(start);
  const reachDistance = clamp(delta.length(), 0.06, 0.645);
  const reachDirection = delta.normalize();
  const elbowProjectionDistance = (0.35 * 0.35 - 0.3 * 0.3 + reachDistance * reachDistance) / (2 * reachDistance);
  const elbowOffset = Math.sqrt(Math.max(0, 0.35 * 0.35 - elbowProjectionDistance * elbowProjectionDistance));
  const pole = new THREE.Vector3(-1, -0.4, -0.1);
  pole.addScaledVector(reachDirection, -pole.dot(reachDirection)).normalize();
  const elbow = start.clone().addScaledVector(reachDirection, elbowProjectionDistance).addScaledVector(pole, elbowOffset);
  rig.rArm.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), elbow.clone().sub(start).normalize());
  rig.rElbow.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), target.clone().sub(elbow).normalize().applyQuaternion(rig.rArm.quaternion.clone().invert()));
}

export function poseKnight(rig, clock) {
  const actorState = rig.actor;
  const motionTime = actorState.time;
  const attack = attackFrame(actorState.data, motionTime);
  const attacking = actorState.state === 'attack';
  const profile = attacking ? attack.profile : WEAPONS[actorState.weapon].poseProfile;
  const spec = {
    family: profile.startsWith('heavy') ? 'heavy' : profile.startsWith('silver') ? 'silver' : 'balder',
    scale: rig.root.scale.x
  };
  const ranged = !!actorState.ranged;
  rig.body.position.x = 0;
  rig.rHand.rotation.set(0, 0, 0);
  rig.lHand.rotation.set(0, 0, 0);
  rig.knightMelee.visible = !ranged;
  rig.knightMelee.scale.setScalar(1);
  if (rig.knightRanged) {
    if (ranged) {
      rig.weapon.add(rig.knightRanged);
      rig.knightRanged.position.set(0, 0, 0);
      rig.knightRanged.rotation.set(0, 0, 0);
    } else {
      rig.spine.add(rig.knightRanged);
      rig.knightRanged.position.set(0, 0.1, -0.35);
      rig.knightRanged.rotation.set(-Math.PI / 2, 0, 0.2);
    }
    rig.knightRanged.visible = true;
  }
  const greatbow = ranged && actorState.rangedModel === 'greatbow';
  (greatbow ? rig.lHand : rig.rHand).add(rig.weapon);
  rig.weapon.position.set(0, 0, 0);
  if (attacking && attack.motion === 'switch') {
    poseSwitch(rig, motionTime, attack);
    return;
  }
  if (!['idle', 'guard', 'attack'].includes(actorState.state)) {
    return;
  }
  const idle = new THREE.Vector3(spec.family === 'heavy' ? -0.13 : profile === 'silverSpear' ? -0.16 : -0.1, profile === 'silverSpear' ? 0.78 : 0.8, 0.6).normalize();
  let direction = idle.clone();
  let shieldReach = 0;
  let shieldLift = 0;
  if (!actorState.guard) {
    rig.rArm.rotation.set(-0.23, -0.15, -0.12);
    rig.rElbow.rotation.x = -0.55;
  }
  if (attacking) {
    const wind = smooth((motionTime - (attack.poseStart || 0)) / Math.max(0.01, attack.windup - (attack.poseStart || 0)));
    const swing = smooth((motionTime - attack.windup) / Math.max(0.01, attack.active));
    const recover = smooth((motionTime - attack.windup - attack.active) / Math.max(0.01, attack.recovery));
    const weight = 1 - recover;
    const load = wind * weight;
    rig.body.position.y -= 0.065 * load;
    rig.rLeg.rotation.x = -0.26 * load;
    rig.lLeg.rotation.x = 0.3 * load;
    rig.rKnee.rotation.x = 0.16 * load;
    rig.lKnee.rotation.x = 0.12 * load;
    if (attack.motion === 'slash') {
      const sign = attack.combo === 1 ? -1 : 1;
      const arc = attackSweep(attack, motionTime);
      rig.spine.rotation.y = lerp(-0.68 * sign, 0.85 * sign, swing) * load;
      rig.rArm.rotation.set(lerp(-1, -0.79, swing) * load, lerp(-1.1 * sign, 1.17 * sign, swing) * load, -0.23 * load);
      rig.rElbow.rotation.x = lerp(-1.36, -0.16, swing) * load;
      direction.set(Math.sin(arc), lerp(0.22, -0.08, swing), Math.cos(arc));
      if (attack.spin) {
        rig.body.rotation.y = lerp(-0.3 * wind, -Math.PI * 2, swing);
        rig.spine.rotation.y = 0.32 * load;
        rig.spine.rotation.z = -0.12 * Math.sin(swing * Math.PI) * weight;
        const step = Math.sin(swing * Math.PI * 2);
        rig.rLeg.rotation.set(-0.35 * step, 0.35 * step, 0);
        rig.lLeg.rotation.set(0.35 * step, -0.35 * step, 0);
        rig.rKnee.rotation.x = Math.max(0, step) * 0.5;
        rig.lKnee.rotation.x = Math.max(0, -step) * 0.5;
        rig.body.position.y -= Math.sin(swing * Math.PI) * 0.09 * weight;
        rig.rArm.rotation.y = -0.45 * load;
      }
    } else if (attack.motion === 'overhead') {
      rig.rArm.rotation.set(lerp(-2.65, -0.7, swing) * load, -0.12, -0.15);
      rig.rElbow.rotation.x = lerp(-1.12, -0.09, swing) * load;
      rig.spine.rotation.x = lerp(-0.24, 0.56, swing) * load;
      rig.body.position.y -= 0.1 * swing * weight;
      const arc = lerp(-0.4, 2.14, swing);
      direction.set(0, Math.cos(arc), Math.sin(arc));
    } else if (attack.motion === 'shieldBash') {
      shieldReach = Math.sin(swing * Math.PI * 0.8) * load;
      rig.spine.rotation.set(0.22 * load, lerp(0.34, -0.4, swing) * load, -0.07 * load);
      rig.rArm.rotation.set(0.1, 0, -0.22);
      direction.copy(idle);
      rig.lLeg.rotation.x = -0.35 * load;
    } else if (attack.motion === 'thrust') {
      rig.spine.rotation.set(lerp(0.02, 0.28, swing) * load, lerp(-0.44, 0.18, swing) * load, 0);
      rig.rArm.rotation.set(lerp(-0.38, -1.47, swing) * load, -0.1 * load, -0.07);
      rig.rElbow.rotation.x = lerp(-1.52, -0.04, swing) * load;
      direction.set(0, lerp(0.15, 0, swing), 1);
      if (attack.shieldLift) {
        shieldLift = 0.4 * load;
      }
    } else if (attack.motion === 'parryStance') {
      rig.rArm.rotation.set(-0.92, -0.08, -0.09);
      rig.rElbow.rotation.x = -1.25;
      direction.set(-0.04, 0.3, 1);
      shieldLift = 0.16 * wind;
      rig.spine.rotation.y = -0.22 * wind;
      rig.rLeg.rotation.x = -0.18;
      rig.lLeg.rotation.x = 0.2;
    } else if (attack.motion === 'switch') {
      rig.rArm.rotation.set(0.12, -0.75 * Math.sin(wind * Math.PI), -0.22);
      rig.spine.rotation.y = -0.24 * Math.sin(wind * Math.PI);
      direction.set(-0.25, 0.5, -0.5);
      shieldLift = -0.06;
    }
    if (spec.family === 'balder' && attack.motion === 'slash' && !attack.twoHanded) {
      direction.y = lerp(attack.combo === 1 ? -0.28 : 0.42, attack.combo === 1 ? 0.36 : -0.32, swing);
      rig.spine.rotation.z = lerp(-0.12, 0.14, swing) * load;
      rig.rLeg.rotation.x -= 0.18 * swing * weight;
      rig.lKnee.rotation.x += 0.2 * swing * weight;
    }
    if (spec.family === 'balder' && attack.motion === 'thrust') {
      rig.rHand.rotation.y = lerp(-0.3, 0.06, swing) * load;
      rig.spine.rotation.z = -0.08 * load;
      rig.rKnee.rotation.x += 0.2 * swing * weight;
      rig.rElbow.rotation.x -= 0.3 * recover * (1 - recover);
    }
    if (spec.family === 'heavy') {
      const great = profile === 'heavyGreatsword';
      const brace = Math.sin(wind * Math.PI * 0.5) * weight;
      rig.body.position.y -= 0.09 * brace;
      rig.spine.rotation.x += lerp(-0.18, great ? 0.32 : 0.24, swing) * brace;
      rig.rLeg.rotation.z = -0.1 * brace;
      rig.lLeg.rotation.z = 0.1 * brace;
      rig.rKnee.rotation.x += 0.28 * swing * weight;
      rig.lKnee.rotation.x += 0.22 * (1 - swing) * brace;
      rig.spine.rotation.z += (great ? -0.14 : 0.12) * brace;
      if (attack.motion === 'slash') {
        direction.y = lerp(great ? 0.46 : 0.2, -0.12, swing);
        rig.rElbow.rotation.x -= 0.35 * (1 - swing) * brace;
      }
      if (great && attack.motion === 'overhead') {
        rig.rArm.rotation.y = -0.28 * brace;
        direction.x = -0.12 * (1 - swing);
      }
      if (actorState.data.approach) {
        rig.spine.rotation.x += 0.24 * brace;
        rig.lArm.rotation.x -= 0.2 * brace;
      }
    }
    if (attack.counterOnly) {
      rig.body.position.y -= 0.08 * load;
      rig.spine.rotation.set(0.35 * swing * weight, -0.32 * (1 - swing) * load, 0);
      rightHand(rig, new THREE.Vector3(lerp(-0.3, -0.1, swing), lerp(-0.04, 0.13, swing), lerp(0.05, 0.55, swing)));
      rig.rHand.rotation.y = -0.2 * load;
      rig.rLeg.rotation.x = -0.4 * load;
      rig.lKnee.rotation.x = 0.32 * load;
      direction.set(0, 0.02, 1);
    }
    if (attack.shieldLift) {
      shieldLift = 0.43 * load;
      rig.rArm.rotation.x = lerp(-0.7, -1.46, swing) * load;
      rig.rElbow.rotation.x = lerp(-1.15, -0.08, swing) * load;
      direction.set(0, -0.04, 1);
      rig.rLeg.rotation.x = -0.35 * load;
      rig.lKnee.rotation.x = 0.23 * load;
    }
    if (actorState.data.approach && motionTime < attack.windup) {
      const phase = motionTime * (attack.playbackRate || 1) * (spec.family === 'heavy' ? 9 : 16);
      const amp = 0.44 * Math.sin(clamp(motionTime / attack.windup, 0, 1) * Math.PI);
      rig.rLeg.rotation.x = Math.sin(phase) * amp;
      rig.lLeg.rotation.x = -Math.sin(phase) * amp;
      rig.rKnee.rotation.x = Math.max(0, -Math.sin(phase)) * 0.45;
      rig.lKnee.rotation.x = Math.max(0, Math.sin(phase)) * 0.45;
      rig.body.position.y += Math.abs(Math.sin(phase)) * 0.035;
    }
    if (actorState.data.attackId === 'runningSlash' && motionTime < attack.windup) {
      rig.rArm.rotation.set(-2.35 - 0.3 * wind, -0.22, -0.18);
      rig.rElbow.rotation.x = -0.9;
      const carry = lerp(-1.1, -0.4, wind);
      direction.set(-0.08, Math.cos(carry), Math.sin(carry));
      rig.spine.rotation.x = 0.22;
      rig.spine.rotation.y = -0.2;
      rig.lArm.rotation.x = -0.35;
    }
    if (!['parryStance', 'switch'].includes(attack.motion)) {
      direction.normalize().lerp(idle, 1 - load).normalize();
    }
  }
  if (ranged) {
    const draw = attacking ? smooth(motionTime / actorState.data.windup) * (1 - smooth((motionTime - actorState.data.windup) / 0.12)) : 0;
    rig.spine.rotation.y = greatbow ? -0.3 : 0;
    if (greatbow) {
      rig.solveLeftArm(new THREE.Vector3(0.18, 0.17, 0.51), new THREE.Vector3(0.7, -0.3, 0));
      rightHand(rig, new THREE.Vector3(0.13, 0.17, 0.51 - 0.59 * draw));
      const positions = rig.bowString.geometry.attributes.position;
      positions.setXYZ(1, 0, 0, -0.59 * draw);
      positions.needsUpdate = true;
      rig.bowArrow.position.z = -0.59 * draw;
      rig.bowArrow.visible = !attacking || motionTime <= actorState.data.windup || motionTime > actorState.data.windup + 0.75;
    } else {
      const reload = attacking ? clamp((motionTime - actorState.data.windup - 0.12) / Math.max(0.1, actorState.data.recovery - 0.12), 0, 1) : 0;
      const lower = Math.sin(reload * Math.PI);
      const cock = smooth(reload / 0.45);
      const seat = smooth((reload - 0.45) / 0.25);
      rightHand(rig, new THREE.Vector3(-0.16, 0.12 - 0.22 * lower, 0.43 - 0.1 * lower));
      rig.solveLeftArm(new THREE.Vector3(0.06, 0.08 - 0.25 * lower, lerp(0.47, -0.05, cock) + 0.45 * seat), new THREE.Vector3(0.7, -0.4, 0));
      faceWeapon(rig, new THREE.Vector3(0, -0.5 * lower, 1));
      if (rig.crossbowBolt) {
        rig.crossbowBolt.visible = !attacking || motionTime <= actorState.data.windup || reload > 0.75;
      }
      return;
    }
    faceWeapon(rig, new THREE.Vector3(0, 0, 1));
    return;
  }
  if (attacking && attack.motion === 'overhead') {
    rig.root.updateMatrixWorld(true);
    const hand = rig.rHand.getWorldPosition(new THREE.Vector3());
    const length = profile === 'heavyMace' ? 1.35 : 1.9;
    const floor = clamp((actorState.y + 0.055 - hand.y) / (length * spec.scale), -0.98, 0.98);
    if (direction.y < floor) {
      const scale = Math.sqrt(1 - floor * floor) / (Math.hypot(direction.x, direction.z) || 1);
      direction.set(direction.x * scale, floor, direction.z * scale);
    }
  }
  rig.aimWeapon(direction);
  if (!actorState.guard && !actorState.twoHand) {
    rig.solveLeftArm(attack.counterOnly ? new THREE.Vector3(0.08, 0.14, 0.53) : new THREE.Vector3(0.36 - shieldReach * 0.2, 0.01 + shieldLift, 0.23 + shieldReach * 0.36), new THREE.Vector3(0.7, -0.5, -0.2));
    rig.root.updateMatrixWorld(true);
    const q = rig.root.getWorldQuaternion(new THREE.Quaternion());
    q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08 - shieldLift * 0.8, -0.12, 0.03)));
    rig.shield.quaternion.copy(rig.lHand.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
    rig.shield.position.copy(new THREE.Vector3(0.05, 0.08, 0.13).applyQuaternion(rig.shield.quaternion));
  }
}

function poseSwitch(rig, motionTime, attack) {
  const stow = smooth(motionTime / Math.max(0.1, attack.windup));
  const draw = smooth((motionTime - attack.windup) / Math.max(0.1, attack.recovery));
  rig.rHand.add(rig.weapon);
  rig.weapon.position.set(0, 0, 0);
  rig.spine.rotation.y = lerp(-0.28, 0.12, draw) * Math.sin(motionTime / attack.duration * Math.PI);
  rig.rArm.rotation.set(lerp(0.3, -0.25, draw), -0.4 * (1 - draw), -0.1);
  rig.rElbow.rotation.x = lerp(-1.15, -0.55, draw);
  rig.solveLeftArm(new THREE.Vector3(0.2, 0.1, 0.48 - 0.64 * stow), new THREE.Vector3(0.7, -0.4, -0.2));
  if (rig.knightRanged) {
    rig.spine.add(rig.knightRanged);
    rig.knightRanged.visible = true;
    rig.knightRanged.position.set(lerp(0.2, 0, stow), 0.1, lerp(0.48, -0.35, stow));
    rig.knightRanged.rotation.set(-Math.PI / 2 * stow, 0, 0.2 * stow);
  }
  rig.knightMelee.visible = draw > 0;
  rig.knightMelee.scale.setScalar(Math.max(0.001, draw));
  faceWeapon(rig, new THREE.Vector3(-0.1, lerp(-0.7, 0.8, draw), lerp(-0.1, 0.6, draw)));
  rig.shield.visible = rig.actor.rangedModel === 'greatbow' && draw > 0;
  rig.shield.scale.setScalar(Math.max(0.001, draw));
}
