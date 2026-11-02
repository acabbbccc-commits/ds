import * as THREE from 'three';
import {
  clamp,
  lerp,
  smooth
} from '../core/math.js';
import {
  attackFrame,
  attackSweep
} from '../combat/attack-motion.js';

export function poseBlackKnight(rig, clock) {
  const actorState = rig.actor;
  const motionTime = actorState.time;
  const attack = attackFrame(actorState.data, motionTime);
  if (!['idle', 'guard', 'attack'].includes(actorState.state)) {
    return;
  }
  const direction = new THREE.Vector3(-0.13, 0.76, 0.64);
  rig.spine.rotation.x = 0.09;
  rig.head.rotation.x = -0.07;
  rig.rArm.rotation.set(-0.25, -0.18, -0.14);
  rig.rElbow.rotation.x = -0.55;
  let shieldReach = 0;
  let shieldLift = 0;
  if (actorState.state === 'attack') {
    const wind = smooth((motionTime - (attack.poseStart || 0)) / (attack.windup - (attack.poseStart || 0)));
    const swing = smooth((motionTime - attack.windup) / attack.active);
    const recover = smooth((motionTime - attack.windup - attack.active) / attack.recovery);
    const weight = 1 - recover;
    const load = wind * weight;
    rig.body.position.y -= 0.08 * load;
    rig.rLeg.rotation.x = -0.3 * load;
    rig.lLeg.rotation.x = 0.32 * load;
    rig.rKnee.rotation.x = 0.22 * load;
    rig.lKnee.rotation.x = 0.12 * load;
    shieldLift = 0.06 * load;
    if (attack.motion === 'slash') {
      const sign = attack.combo === 1 ? -1 : 1;
      const arc = attackSweep(attack, motionTime);
      rig.spine.rotation.y = lerp(-0.64 * sign, 0.82 * sign, swing) * load;
      rig.rArm.rotation.set(lerp(-1.05, -0.85, swing) * load, lerp(-1 * sign, 1.1 * sign, swing) * load, -0.3 * load);
      rig.rElbow.rotation.x = lerp(-1.25, -0.2, swing) * load;
      direction.set(Math.sin(arc), lerp(0.25, -0.08, swing), Math.cos(arc));
    } else if (attack.motion === 'overhead') {
      rig.rArm.rotation.set(lerp(-2.7, -0.75, swing) * load, 0, -0.13);
      rig.rElbow.rotation.x = lerp(-0.85, -0.12, swing) * load;
      rig.spine.rotation.x = lerp(-0.22, 0.6, swing) * load;
      const arc = lerp(-0.4, 2.1, swing);
      direction.set(0, Math.cos(arc), Math.sin(arc));
      rig.body.position.y -= 0.12 * swing * weight;
    } else if (attack.motion === 'underhand') {
      rig.spine.rotation.set(lerp(0.32, -0.22, swing) * load, lerp(-0.8, 1.05, swing) * load, 0);
      rig.rArm.rotation.set(lerp(0.25, -2.35, swing) * load, lerp(-0.75, 0.2, swing) * load, -0.25 * load);
      rig.rElbow.rotation.x = lerp(-0.25, -0.45, swing) * load;
      const arc = lerp(-1.12, 1.28, swing);
      direction.set(-0.18, Math.sin(arc), Math.cos(arc));
      rig.body.position.y += 0.12 * swing * weight;
    } else if (attack.motion === 'shieldBash') {
      shieldReach = Math.sin(swing * Math.PI * 0.8) * load;
      shieldLift = 0.07 * load;
      rig.spine.rotation.set(0.16 * load, lerp(0.35, -0.45, swing) * load, -0.08 * load);
      rig.rArm.rotation.set(0.15, 0, -0.2);
      direction.set(-0.3, 0.45, 0.84);
      rig.lLeg.rotation.x = -0.38 * load;
      rig.rLeg.rotation.x = 0.35 * load;
    } else {
      rig.spine.rotation.y = lerp(-0.5, 0.26, swing) * load;
      rig.spine.rotation.x = lerp(0.02, 0.3, swing) * load;
      rig.rArm.rotation.set(lerp(-0.3, -1.48, swing) * load, -0.15 * load, -0.08);
      rig.rElbow.rotation.x = lerp(-1.55, -0.08, swing) * load;
      direction.set(lerp(-0.45, 0, wind), lerp(0.55, 0, wind), 1);
      if (actorState.data.approach && motionTime < attack.windup) {
        const run = Math.sin(motionTime * 15);
        const amp = 0.42 * Math.sin(clamp(motionTime / attack.windup, 0, 1) * Math.PI);
        rig.rLeg.rotation.x = run * amp;
        rig.lLeg.rotation.x = -run * amp;
        rig.rKnee.rotation.x = Math.max(0, -run) * amp;
        rig.lKnee.rotation.x = Math.max(0, run) * amp;
        rig.body.position.y += Math.abs(Math.sin(motionTime * 15)) * 0.035;
      }
    }
    direction.normalize().lerp(new THREE.Vector3(-0.13, 0.76, 0.64), recover);
  }
  direction.normalize();
  if (actorState.state === 'attack' && ['overhead', 'underhand'].includes(attack.motion)) {
    rig.root.updateMatrixWorld(true);
    const hand = rig.rHand.getWorldPosition(new THREE.Vector3());
    const floorY = clamp((actorState.y + 0.055 - hand.y) / (2.18 * rig.root.scale.x), -0.98, 0.98);
    if (direction.y < floorY) {
      const horizontal = Math.hypot(direction.x, direction.z) || 1;
      const scale = Math.sqrt(1 - floorY * floorY) / horizontal;
      direction.set(direction.x * scale, floorY, direction.z * scale);
    }
  }
  rig.aimWeapon(direction);
  if (!actorState.guard && !actorState.twoHand) {
    rig.solveLeftArm(new THREE.Vector3(0.39 - shieldReach * 0.25, 0.02 + shieldLift, 0.25 + shieldReach * 0.34), new THREE.Vector3(0.7, -0.5, -0.2));
    rig.root.updateMatrixWorld(true);
    const facing = rig.root.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08, -0.16, 0.04)));
    rig.shield.quaternion.copy(rig.lHand.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(facing));
    rig.shield.position.copy(new THREE.Vector3(0.05, 0.08, 0.13).applyQuaternion(rig.shield.quaternion));
  }
}
