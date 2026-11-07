import { smooth } from '../core/math.js';

export function applyParryPose(rig, time) {
  const p = smooth(time / 0.25) * (1 - smooth((time - 0.3) / 0.5));
  rig.lArm.rotation.set(-0.95, -1.5 * p, 0.35 * p);
  rig.lElbow.rotation.x = -0.45;
  rig.spine.rotation.y = -0.3 * p;
}
