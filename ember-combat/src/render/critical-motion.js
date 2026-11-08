import * as THREE from 'three';
import { lerp, smooth } from '../core/math.js';
import { WEAPONS } from '../data/weapons.js';
import { CRITICAL_CONTACT_SECONDS, CRITICAL_DURATION_SECONDS } from '../data/critical.js';

const key = (time, hand, blade, posture = {}) => ({
  time, hand, blade,
  lean: 0, turn: 0, roll: 0, depth: 0, crouch: 0, stride: 0, ...posture
});
const contact = (hand, blade, posture) => key(CRITICAL_CONTACT_SECONDS, hand, blade, posture);

const motions = {
  straightSword: [
    key(0, [-0.35, 0.02, 0.05], [0, 0.55, 0.84]),
    key(0.62, [-0.43, 0.08, -0.22], [0.05, 0.04, 1], { turn: -0.24, stride: 0.14 }),
    contact([-0.16, -0.04, 0.43], [0, 0.02, 1], { lean: 0.18, depth: 0.12, stride: 0.3 }),
    key(1.12, [-0.14, -0.06, 0.44], [0, 0.02, 1], { lean: 0.22, turn: 0.12, depth: 0.12, stride: 0.3 }),
    key(1.55, [-0.48, 0.04, -0.21], [-0.25, 0.12, 0.96], { turn: -0.28, depth: -0.08, stride: -0.18 }),
    key(1.85, [-0.37, 0.02, 0.02], [0, 0.5, 0.87])
  ],
  axe: [
    key(0, [-0.38, -0.02, 0.06], [-0.1, 0.6, 0.8]),
    key(0.32, [-0.49, -0.07, -0.22], [-0.6, 0.1, 0.8], { turn: -0.5, crouch: 0.06 }),
    key(0.52, [-0.16, 0.02, 0.38], [0.1, 0.22, 0.97], { turn: 0.18, lean: 0.22, depth: 0.08 }),
    key(0.68, [-0.23, 0.71, 0.03], [0.12, 0.99, -0.08], { lean: -0.16, turn: -0.25, stride: 0.2 }),
    contact([-0.18, 0.38, 0.43], [0.06, -0.3, 0.95], { lean: 0.44, turn: 0.24, depth: 0.09, crouch: 0.12, stride: 0.34 }),
    key(1.22, [-0.25, -0.12, 0.36], [0.15, -0.25, 0.96], { lean: 0.3, turn: 0.3, crouch: 0.13, stride: 0.3 }),
    key(1.72, [-0.46, -0.04, -0.08], [-0.5, 0.55, 0.67], { turn: -0.2 })
  ],
  curvedSword: [
    key(0, [-0.4, 0.02, 0.06], [-0.22, 0.42, 0.88]),
    key(0.6, [-0.54, -0.04, -0.1], [-0.5, 0.12, 0.86], { turn: -0.48, crouch: 0.05 }),
    contact([-0.19, -0.06, 0.44], [0.08, 0.03, 1], { turn: 0.12, lean: 0.2, depth: 0.1, stride: 0.26 }),
    key(1.03, [-0.12, -0.09, 0.4], [0.4, 0.02, 0.92], { turn: 0.32, lean: 0.22, depth: 0.1, stride: 0.26 }),
    key(1.43, [-0.62, 0.04, 0.04], [-0.97, 0.12, 0.22], { turn: -0.72, roll: 0.3, depth: -0.06, stride: -0.16 }),
    key(1.8, [-0.47, 0.02, -0.04], [-0.6, 0.3, 0.74], { turn: -0.3 })
  ],
  hammer: [
    key(0, [-0.35, 0.02, 0.06], [0, 0.65, 0.76]),
    key(0.3, [-0.44, -0.18, -0.22], [0, -0.32, 0.95], { turn: -0.28, lean: 0.18, crouch: 0.1 }),
    key(0.5, [-0.12, 0.04, 0.39], [0, 0.35, 0.94], { lean: 0.24, depth: 0.08, stride: 0.2 }),
    key(0.68, [-0.14, 0.78, 0.02], [0, 0.98, -0.18], { lean: -0.22, depth: 0.02, stride: 0.25 }),
    contact([-0.14, 0.48, 0.4], [0, -0.22, 0.98], { lean: 0.48, depth: 0.1, crouch: 0.16, stride: 0.36 }),
    key(1.24, [-0.2, -0.14, 0.32], [0, -0.2, 0.98], { lean: 0.4, crouch: 0.18, stride: 0.3 }),
    key(1.8, [-0.36, -0.12, 0], [0, 0.6, 0.8], { lean: 0.1 })
  ],
  dagger: [
    key(0, [-0.38, 0.04, 0.1], [0, 0.3, 0.95]),
    key(0.67, [-0.39, 0.3, -0.12], [0.05, -0.4, 0.92], { turn: -0.32, crouch: 0.1, depth: 0.07 }),
    contact([-0.12, 0.13, 0.39], [0.02, -0.12, 0.99], { lean: 0.2, turn: 0.18, depth: 0.14, crouch: 0.06, stride: 0.34 }),
    key(1.02, [-0.12, 0.1, 0.37], [-0.1, -0.08, 0.99], { lean: 0.24, turn: -0.2, depth: 0.14, crouch: 0.08, stride: 0.34 }),
    key(1.31, [-0.43, 0.22, -0.15], [-0.3, 0.45, 0.84], { turn: -0.5, depth: -0.04, crouch: 0.08, stride: -0.16 }),
    key(1.76, [-0.38, -0.03, 0.08], [0, 0.4, 0.92])
  ],
  spear: [
    key(0, [-0.36, -0.04, -0.12], [0, 0.25, 0.97]),
    key(0.58, [-0.4, 0.02, -0.46], [0, 0.02, 1], { turn: -0.36, lean: -0.06, stride: 0.18 }),
    contact([-0.18, -0.05, 0.36], [0, 0.01, 1], { lean: 0.2, depth: 0.12, stride: 0.38 }),
    key(1.16, [-0.16, -0.08, 0.36], [0, 0.01, 1], { lean: 0.24, depth: 0.12, stride: 0.38 }),
    key(1.53, [-0.37, -0.04, -0.46], [0, 0.08, 1], { turn: -0.3, lean: -0.12, depth: -0.12, stride: -0.22 }),
    key(1.86, [-0.36, -0.04, -0.12], [0, 0.25, 0.97])
  ],
  colossalSword: [
    key(0, [-0.34, 0.08, 0.04], [-0.1, 0.85, 0.52]),
    key(0.27, [-0.4, -0.12, -0.16], [-0.18, 0.05, 0.98], { turn: -0.45, crouch: 0.12 }),
    key(0.48, [-0.16, 0.05, 0.35], [0, 0.32, 0.95], { lean: 0.22, depth: 0.06, stride: 0.2 }),
    key(0.67, [-0.16, 0.76, -0.12], [0, 0.94, -0.34], { lean: -0.24, turn: -0.16, stride: 0.24 }),
    contact([-0.16, 0.58, 0.37], [0, -0.18, 0.98], { lean: 0.48, turn: 0.14, depth: 0.1, crouch: 0.17, stride: 0.4 }),
    key(1.28, [-0.21, -0.1, 0.34], [0, -0.18, 0.98], { lean: 0.44, crouch: 0.19, stride: 0.36 }),
    key(1.82, [-0.4, 0.12, -0.12], [-0.3, 0.8, 0.52], { turn: -0.24, lean: 0.08 })
  ],
  greatsword: [
    key(0, [-0.37, 0.06, 0.04], [-0.12, 0.8, 0.58]),
    key(0.57, [-0.52, -0.17, -0.22], [-0.3, -0.25, 0.92], { turn: -0.6, lean: 0.24, crouch: 0.15 }),
    contact([-0.15, -0.08, 0.37], [0.06, 0.28, 0.96], { turn: 0.32, lean: 0.16, depth: 0.09, stride: 0.34 }),
    key(1.06, [-0.16, 0.52, 0.26], [0.12, 0.94, 0.32], { turn: 0.5, lean: -0.16, stride: 0.26 }),
    key(1.5, [-0.48, 0.33, -0.1], [-0.4, 0.75, 0.52], { turn: -0.38, depth: -0.08 }),
    key(1.84, [-0.36, 0.04, 0.04], [-0.12, 0.8, 0.58])
  ],
  thrustingSword: [
    key(0, [-0.36, 0.02, 0.06], [0, 0.15, 0.99]),
    key(0.65, [-0.45, 0.12, -0.29], [0, 0, 1], { turn: -0.56, lean: -0.04, stride: 0.24 }),
    contact([-0.07, 0.1, 0.49], [0, 0.01, 1], { turn: 0.18, lean: 0.14, depth: 0.12, stride: 0.4 }),
    key(1.15, [-0.08, 0.1, 0.48], [0, 0.01, 1], { turn: 0.22, lean: 0.16, depth: 0.12, stride: 0.4 }),
    key(1.48, [-0.46, 0.12, -0.3], [0, 0.02, 1], { turn: -0.6, depth: -0.08, stride: -0.22 }),
    key(1.84, [-0.36, 0.02, 0.06], [0, 0.15, 0.99])
  ]
};

function sampleMotion(frames, time) {
  const index = frames.findIndex(frame => frame.time >= time);
  const end = frames[index < 0 ? frames.length - 1 : index];
  const start = frames[Math.max(0, index < 0 ? frames.length - 1 : index - 1)];
  const mix = smooth((time - start.time) / Math.max(0.001, end.time - start.time));
  const pose = {};
  for (const field of ['lean', 'turn', 'roll', 'depth', 'crouch', 'stride']) pose[field] = lerp(start[field], end[field], mix);
  for (const field of ['hand', 'blade']) pose[field] = new THREE.Vector3(...start[field]).lerp(new THREE.Vector3(...end[field]), mix);
  return pose;
}

export function applyCriticalPose(rig) {
  const actor = rig.actor;
  const time = actor.time;
  const profile = actor.data.criticalMotion || WEAPONS[actor.weapon].criticalMotion;
  const pose = sampleMotion(motions[profile], time);
  const weight = smooth(time / 0.16) * (1 - smooth((time - 1.83) / (CRITICAL_DURATION_SECONDS - 1.83)));
  const backstab = actor.data.kind === 'backstab';
  const heavy = ['axe', 'hammer', 'colossalSword'].includes(profile);
  const recoil = smooth((time - 1.2) / 0.18) * (1 - smooth((time - 1.6) / 0.2));
  if (backstab) {
    pose.turn *= 0.65;
    pose.lean += 0.08;
    pose.hand.y -= heavy ? 0 : 0.08;
    pose.depth += 0.04;
  }
  rig.body.position.y -= pose.crouch * weight;
  rig.body.position.z += pose.depth * weight;
  rig.spine.rotation.x = lerp(rig.spine.rotation.x, pose.lean, weight);
  rig.spine.rotation.y = lerp(rig.spine.rotation.y, pose.turn, weight);
  rig.head.rotation.x = -pose.lean * 0.35 * weight;
  rig.rLeg.rotation.x = -pose.stride * weight;
  rig.lLeg.rotation.x = (pose.stride + (backstab ? 0.5 : 0.25) * recoil) * weight;
  rig.rKnee.rotation.x = (pose.crouch * 2 + Math.max(0, pose.stride) * 0.35) * weight;
  rig.lKnee.rotation.x = pose.crouch * 1.8 * weight;
  rig.lArm.rotation.x = lerp(rig.lArm.rotation.x, -0.3 - recoil * 0.5, weight);
  rig.lArm.rotation.y = lerp(rig.lArm.rotation.y, profile === 'thrustingSword' ? -0.8 : -0.1, weight);
  rig.lArm.rotation.z = lerp(rig.lArm.rotation.z, 0.48, weight);
  rig.lElbow.rotation.x = lerp(rig.lElbow.rotation.x, -0.6 - recoil * 0.3, weight);
  rig.solveArm('r', pose.hand, new THREE.Vector3(-1, -0.3, -0.2), weight);
  rig.root.updateMatrixWorld(true);
  const idleDirection = new THREE.Vector3(0, 0, 1).applyQuaternion(rig.weapon.getWorldQuaternion(new THREE.Quaternion()));
  idleDirection.applyQuaternion(rig.root.getWorldQuaternion(new THREE.Quaternion()).invert());
  rig.aimWeapon(idleDirection.lerp(pose.blade.normalize(), weight).normalize());
  rig.weapon.rotateZ(pose.roll * weight);
}

export function applyCriticalVictimPose(rig) {
  const actor = rig.actor;
  const profile = actor.data.criticalMotion || WEAPONS[actor.data.attacker?.weapon || 'sword'].criticalMotion;
  const time = actor.time;
  const impact = smooth((time - CRITICAL_CONTACT_SECONDS) / 0.1);
  const fall = smooth((time - 1.3) / 0.55);
  const settle = smooth((time - 2.15) / 0.4);
  const heavy = ['axe', 'hammer', 'colossalSword'].includes(profile);
  const backstab = actor.data.kind === 'backstab';
  rig.spine.rotation.x = lerp(0.2, heavy || backstab ? 0.68 : -0.42, impact) * (1 - settle);
  rig.spine.rotation.y = (profile === 'curvedSword' ? -0.4 : profile === 'greatsword' ? 0.3 : 0) * impact * (1 - settle);
  rig.head.rotation.x = -impact * 0.2 * (1 - settle);
  rig.body.position.y -= (heavy ? 0.58 : 0.45) * fall * (1 - settle);
  rig.body.rotation.x = (backstab ? 0.3 : -0.22) * fall * (1 - settle);
  rig.rKnee.rotation.x = rig.lKnee.rotation.x = (0.25 + fall * 0.9) * (1 - settle);
  rig.rArm.rotation.z = -0.35 * impact * (1 - settle);
  rig.lArm.rotation.z = 0.45 * impact * (1 - settle);
}
