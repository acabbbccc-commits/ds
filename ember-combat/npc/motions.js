import { Quaternion, Vector3 } from 'three';
import { videoSamples } from './video-samples.js';

const attackPoses = {
  slash:   { wind: [-.15, -1.42, -.55, -.65, -.65, -.49], hit: [-1.57, .89, .36, -.23, .82, -.29], end: [-1.03, 1.06, .52, -.51, 1.05, -.15] },
  backcut: { wind: [-1.21, .86, .46, -.98, .68, -.49], hit: [-1.36, -1.12, -.47, -.20, -.72, -.37], end: [-.82, -1.25, -.43, -.27, -.83, -.15] },
  cleave:  { wind: [-2.56, -.34, -.20, -.85, -.23, -.37], hit: [-.96, .19, -.12, -.12, .10, -.54], end: [-.23, .26, -.17, -.23, .20, -.26] },
  thrust:  { wind: [-.38, -.18, -.16, -1.25, -.48, -.40], hit: [-1.30, .18, .12, -.06, .27, -.92], end: [-1.24, .18, .18, -.23, .39, -.54] },
  bash:    { wind: [-.42, -.28, -.16, -.55, -.47, -.27], hit: [-.73, .05, -.24, -.47, .50, -.58], end: [-.58, .10, -.28, -.61, .33, -.35] },
  hook:    { wind: [-.40, -1.54, -.65, -.76, -.64, -.56], hit: [-1.17, .03, -.19, -.20, .42, -.53], end: [-1.29, .83, .47, -.75, .81, -.34] },
  cast:    { wind: [-2.29, -.32, -.28, -.58, -.32, -.19], hit: [-1.49, -.07, -.07, -.14, .19, -.23], end: [-1.43, .21, -.17, -.44, .28, -.15] },
  punch:   { wind: [-.49, -.23, -.12, -1.05, -.53, -.51], hit: [-1.57, .22, .13, -.09, .56, -.58], end: [-1.04, .34, .14, -.56, .43, -.31] },
  kick:    { wind: [-.55, .09, -.30, -.62, -.20, -.68], hit: [.15, .12, -.55, -.28, .04, -1.23], end: [-.32, .03, -.31, -.44, .02, -.53] },
  shoot:   { wind: [-1.64, -.21, -.17, -.29, -.61, -.31], hit: [-1.57, .06, -.19, -.12, -.27, -.32], end: [-1.50, .17, -.13, -.23, -.22, -.17] },
};

export const motionNames = Object.freeze({
  slash: '横斬り', backcut: '返し斬り', cleave: '振り下ろし', thrust: '踏み込み突き', bash: '打ち払い',
  hook: '引っ掛け払い', cast: '投射', punch: '直打ち', kick: '押し蹴り', shoot: '弓射',
});

const rest = [-.16, -.09, -.16, -.31, .02, -.06];
const strikes = new Set(['slash', 'backcut', 'cleave', 'thrust', 'hook']);
const sweeps = new Set(['slash', 'backcut', 'hook']);
const down = new Vector3(0, -1, 0);
const up = new Vector3(0, 1, 0);
const across = new Vector3(1, 0, 0);
const forward = new Vector3(0, 0, 1);
const weaponBounds = new WeakMap();
const neutralProfile = Object.freeze({
  load: .44, reach: .44, stance: .08, shield: 0, weight: .3, width: 1, brace: 1, stride: 1.5, pace: 1, scale: 1,
  carried: 0, breath: 2.12, headTravel: .1,
});
const cap = (value, min = 0, max = 1) => Math.min(Math.max(value, min), max);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = x => x * x * (3 - 2 * x);
const progress = (time, start, end) => cap((time - start) / (end - start));
const gaitCycle = Math.PI * 2;
const sides = ['right', 'left'];
const walkArmCentres = sides.map(side => {
  const samples = videoSamples.walk.samples;
  const channel = `${side}Arm`;
  const drift = samples.at(-1)[channel][0] - samples[0][channel][0];
  return samples.reduce((sum, frame) => sum + (frame[channel][0] - drift * frame.t), 0) / samples.length;
});

export function walkDuration(profile = neutralProfile) {
  return videoSamples.walk.duration / profile.pace;
}

function tangent(before, after) {
  return before * after <= 0 ? 0 : 2 * before * after / (before + after);
}

function sample(clip, phase, cyclic = false) {
  const { samples } = clip;
  const index = Math.max(1, samples.findIndex(frame => frame.t >= cap(phase)));
  const left = samples[index - 1];
  const right = samples[index];
  const interval = right.t - left.t;
  const fraction = cap((phase - left.t) / interval);
  const ease = smooth(fraction);
  const leftWeight = fraction * (1 - fraction) ** 2 * interval;
  const rightWeight = -(fraction ** 2) * (1 - fraction) * interval;
  const atStart = index === 1;
  const atEnd = index === samples.length - 1;
  const previous = atStart ? (cyclic ? samples.at(-2) : left) : samples[index - 2];
  const next = atEnd ? (cyclic ? samples[1] : right) : samples[index + 1];
  const previousTime = previous.t - (cyclic && atStart ? 1 : 0);
  const nextTime = next.t + (cyclic && atEnd ? 1 : 0);
  return (joint, axis) => {
    const a = left[joint][axis];
    const b = right[joint][axis];
    const drift = cyclic ? samples.at(-1)[joint][axis] - samples[0][joint][axis] : 0;
    const incoming = previous === left ? 0 : (a - (previous[joint][axis] - (atStart ? drift : 0))) / (left.t - previousTime);
    const outgoing = next === right ? 0 : (next[joint][axis] + (atEnd ? drift : 0) - b) / (nextTime - right.t);
    const span = (b - a) / interval;
    return mix(a, b, ease) + leftWeight * tangent(incoming, span) + rightWeight * tangent(span, outgoing);
  };
}

function sampleSword(rig, time, attack, profile) {
  const { motion, windup, active, recovery } = attack;
  const clip = motion === 'cleave' ? videoSamples.swordSwing : videoSamples.swordCut;
  const phase = time < windup ? .21 * cap(time / windup)
    : time < windup + active ? mix(.21, .47, cap((time - windup) / active))
    : mix(.47, 1, cap((time - windup - active) / recovery));
  const angle = sample(clip, phase);
  const start = clip.samples[0];
  const amount = Math.sin(Math.PI * phase) ** 2 * mix(.8, 1.14, profile.load);
  const delta = (joint, axis, weight) => {
    const difference = angle(joint, axis) - start[joint][axis];
    return Math.atan2(Math.sin(difference), Math.cos(difference)) * amount * weight;
  };
  const direction = motion === 'backcut' ? -1 : 1;
  rig.chest.rotation.y += direction * delta('hips', 1, .28);
  rig.chest.rotation.x += delta('chest', 0, .29);
  rig.shoulders[0].rotation.x += delta('rightArm', 0, .23);
  rig.forearms[0].rotation.x += delta('rightForeArm', 1, .18);
}

function placeWalkingFoot(rig, index, y, z, pitch, splay) {
  const thigh = rig.thighs[index];
  const shin = rig.shins[index];
  const ankle = rig.ankles[index];
  const side = index === 0 ? -1 : 1;
  const hipRotation = rig.pelvis.quaternion;
  let heelToeLift = 0;
  const shoe = rig.footShapes?.[index];
  if (shoe) {
    const rise = Math.cos(pitch);
    const tilt = Math.sin(pitch);
    let lowest = Infinity;
    for (const [, soleY, soleZ] of shoe.vertices) lowest = Math.min(lowest, soleY * rise - soleZ * tilt);
    heelToeLift = shoe.flatHeight - lowest;
  }
  const target = new Vector3(thigh.position.x + side * splay, thigh.position.y + y + heelToeLift, thigh.position.z + z)
    .applyQuaternion(hipRotation.clone().invert()).sub(thigh.position);
  const a = -shin.position.y;
  const b = -ankle.position.y;
  const bend = Math.acos(cap((target.lengthSq() - a ** 2 - b ** 2) / (2 * a * b), -1, 1));
  const lift = Math.atan2(-target.z, Math.hypot(target.x, target.y)) -
    Math.atan2(b * Math.sin(bend), a + b * Math.cos(bend));
  const lean = Math.atan2(target.x, -target.y);
  thigh.quaternion.setFromAxisAngle(forward, lean).multiply(new Quaternion().setFromAxisAngle(across, lift));
  shin.rotation.x = bend;
  const lowerLeg = hipRotation.clone().multiply(thigh.quaternion).multiply(shin.quaternion);
  ankle.quaternion.setFromAxisAngle(up, side * .085)
    .multiply(new Quaternion().setFromAxisAngle(across, pitch)).premultiply(lowerLeg.invert());
}

function poseWalk(rig, elapsed, actor, profile, guarded = false) {
  const clip = videoSamples.walk;
  const phase = actor?.gaitPhase ?? ((elapsed / walkDuration(profile)) % 1);
  const angle = sample(clip, phase, true);
  const first = clip.samples[0];
  const last = clip.samples.at(-1);
  const loop = (joint, axis) => angle(joint, axis) - (last[joint][axis] - first[joint][axis]) * phase;
  const stride = profile.stride * (guarded ? .64 : 1);
  const stance = mix(.56, .66, profile.weight);
  rig.pelvis.rotation.y = loop('hips', 1) * .43;
  rig.pelvis.rotation.z = loop('hips', 2) * .34;
  const foreLean = mix(.14, .075, profile.weight) * (guarded ? .52 : 1);
  rig.chest.rotation.x += foreLean + .022 * Math.cos(phase * gaitCycle * 2 - .35);
  rig.chest.rotation.y += loop('chest', 1) * (guarded ? .36 : .78);
  rig.chest.rotation.z -= rig.pelvis.rotation.z * .72;
  rig.head.rotation.x -= foreLean * .61;
  rig.head.rotation.y -= rig.chest.rotation.y * .66 + rig.pelvis.rotation.y * .5;
  rig.head.rotation.z -= rig.chest.rotation.z * .64;
  for (const [index, side] of sides.entries()) {
    const step = (phase + index * .5) % 1;
    const passing = progress(step, stance, 1);
    const swing = smooth(passing);
    const swingHeight = Math.sin(Math.PI * swing);
    const heel = -.115;
    const toe = mix(.13, .2, profile.weight);
    const drift = passing * (1 - passing) * (1 - 2 * passing) * (1 - stance);
    const z = stride * (step < stance ? stance * .5 - step : mix(-stance * .5, stance * .5, swing) - drift);
    const knee = Math.max(0, loop(`${side}Shin`, 0));
    const y = -Math.sqrt(.728 ** 2 - (stride * stance * .5) ** 2)
      + swingHeight * (guarded ? .09 : .085 + knee * .095);
    const footRoll = step < stance ? heel * (1 - smooth(progress(step, 0, .135))) + toe * smooth(progress(step, .37, stance))
      : mix(toe, heel, swing) - swingHeight * .21;
    placeWalkingFoot(rig, index, y, z, footRoll, .014 * profile.brace);
    const carried = index === 0 ? (profile.upright ? profile.load * .45 + .48 : profile.load) : profile.carried ?? profile.shield;
    const armSwing = (loop(`${side}Arm`, 0) - walkArmCentres[index]) * mix(.89, .19, carried) * (guarded ? .34 : 1);
    rig.shoulders[index].rotation.x -= armSwing + carried * .11;
    rig.shoulders[index].rotation.y += armSwing * (index === 0 ? -.12 : .12);
    rig.forearms[index].rotation.x -= .06 + carried * .13 + knee * .12 * (1 - carried);
    rig.hands[index].rotation.x += armSwing * .31;
  }
  rig.weapon.rotation.z += Math.sin(phase * gaitCycle - .43) * (profile.upright ? .07 : .045);
  rig.offhand.rotation.x += Math.sin(phase * gaitCycle + .18) * (profile.carried ?? profile.shield) * .08;
  if (rig.cape) {
    rig.cape.rotation.x += .17 + .065 * Math.cos(phase * gaitCycle - .55);
    rig.cape.rotation.y -= loop('hips', 1) * .32;
  }
}

function reset(rig, t, profile) {
  const { body, head, pelvis, chest, shoulders, forearms, hands, thighs, shins, ankles, weapon, offhand, cape } = rig;
  const carried = profile.carried ?? profile.shield;
  const breath = Math.sin(t * (profile.breath ?? neutralProfile.breath));
  const shift = Math.sin(t * .89) * (.025 + profile.stance * .023);
  const glance = (Math.sin(t * .87) * .78 + Math.sin(t * 1.52) * .22) * (profile.headTravel ?? neutralProfile.headTravel);
  body.rotation.set(0, 0, 0);
  body.position.y = 0;
  pelvis.rotation.set(0, profile.stance * .35, shift);
  chest.rotation.set(.031 + profile.weight * .087 + breath * .027, .02 + profile.stance * .64, -shift * .66);
  head.rotation.set(-.022 - breath * .013, -profile.stance * .57 + glance, shift * .31 - glance * .09);
  shoulders[0].rotation.set(rest[0] - profile.load * .15 + breath * .015, rest[1] + profile.stance * .12, rest[2] * profile.width - profile.load * .027);
  shoulders[1].rotation.set(-.22 - carried * .31 + breath * .015, .14 - carried * .24, .18 + carried * .11);
  forearms[0].rotation.set(rest[3] - profile.reach * .16 - profile.load * .058, 0, 0);
  forearms[1].rotation.set(-.33 - carried * .36, 0, 0);
  hands[0].rotation.set(0, 0, 0);
  hands[1].rotation.set(0, 0, 0);
  const right = rest[5] - profile.stance * .36 - profile.weight * .16;
  const left = .04 + profile.stance * .3 - profile.weight * .11;
  thighs[0].rotation.set(right, 0, -.042 * profile.brace);
  thighs[1].rotation.set(left, 0, .049 * profile.brace);
  shins[0].rotation.set(.10 + profile.weight * .27, 0, 0);
  shins[1].rotation.set(.07 + profile.weight * .27, 0, 0);
  ankles[0].rotation.set(-right - shins[0].rotation.x, 0, .035);
  ankles[1].rotation.set(-left - shins[1].rotation.x, 0, -.035);
  weapon.rotation.set(profile.bow ? -.025 : profile.upright ? Math.PI * .355 : Math.PI * (.535 + profile.load * .027),
    .045 + profile.stance * .32, profile.upright ? .23 + profile.reach * .07 : .12 + profile.load * .13);
  offhand.rotation.set(.11 + profile.shield * .19, .10, .06);
  weapon.userData.setDraw?.(0);
  if (cape) cape.rotation.set(.11 + breath * .028, 0, shift * .5);
}

function handRotation(rig) {
  const rotation = new Quaternion();
  for (let joint = rig.hands[0]; joint !== rig.body; joint = joint.parent) rotation.premultiply(joint.quaternion);
  return rotation;
}

function aimRotation(yaw, pitch, roll) {
  return new Quaternion().setFromAxisAngle(up, yaw)
    .multiply(new Quaternion().setFromAxisAngle(across, Math.PI / 2 - pitch))
    .multiply(new Quaternion().setFromAxisAngle(up, roll));
}

function weaponStance(rig) {
  const ready = handRotation(rig).multiply(rig.weapon.quaternion);
  const axis = up.clone().applyQuaternion(ready);
  const yaw = Math.atan2(axis.x, axis.z);
  const pitch = Math.asin(cap(axis.y, -1, 1));
  const rollAxis = across.clone().applyQuaternion(aimRotation(yaw, pitch, 0).invert().multiply(ready));
  return [yaw, pitch, Math.atan2(-rollAxis.z, rollAxis.x)];
}

function weaponCorners(weapon) {
  const cached = weaponBounds.get(weapon);
  if (cached) return cached;
  weapon.updateWorldMatrix(true, true);
  const inverse = weapon.matrixWorld.clone().invert();
  const corners = [];
  weapon.traverse(node => {
    if (!node.isMesh) return;
    node.geometry.computeBoundingBox();
    const { min, max } = node.geometry.boundingBox;
    const transform = inverse.clone().multiply(node.matrixWorld);
    for (const x of [min.x, max.x]) {
      for (const y of [min.y, max.y]) {
        for (const z of [min.z, max.z]) corners.push(new Vector3(x, y, z).applyMatrix4(transform));
      }
    }
  });
  weaponBounds.set(weapon, corners);
  return corners;
}

function clearFloor(rig, pitch, roll) {
  if (pitch >= 0 || !rig.groundHeight) return pitch;
  const grip = rig.body.worldToLocal(rig.weapon.getWorldPosition(new Vector3())).y;
  const allowance = grip - rig.groundHeight('attack') - .013;
  const corners = weaponCorners(rig.weapon);
  const side = Math.sin(roll);
  const depth = Math.cos(roll);
  const clears = angle => {
    const vertical = Math.sin(angle);
    const horizontal = Math.cos(angle);
    return corners.every(point => point.y * vertical - (point.z * depth - point.x * side) * horizontal >= -allowance);
  };
  if (clears(pitch)) return pitch;
  let low = pitch;
  let high = 0;
  for (let i = 0; i < 12; i++) {
    const test = (low + high) / 2;
    if (clears(test)) high = test;
    else low = test;
  }
  return high;
}

function weaponAim(rig, ready, yaw, pitch, roll, amount, avoidFloor = false) {
  if (amount <= 0) return;
  const turn = mix(ready[0], yaw, amount);
  const aimPitch = mix(ready[1], pitch, amount);
  const twist = mix(ready[2], roll, amount);
  const rotation = aimRotation(turn, avoidFloor ? clearFloor(rig, aimPitch, twist) : aimPitch, twist);
  rig.weapon.quaternion.copy(rotation.premultiply(handRotation(rig).invert()));
}

function guideLeftHand(rig, localTarget, amount) {
  if (amount <= 0) return;
  const shoulder = rig.shoulders[1];
  const forearm = rig.forearms[1];
  const upperLength = -forearm.position.y;
  const lowerLength = -rig.hands[1].position.y;
  const target = rig.chest.worldToLocal(rig.weapon.localToWorld(localTarget)).sub(shoulder.position);
  const distance = cap(target.length(), .065, upperLength + lowerLength - .008);
  const axis = target.normalize();
  const bend = new Vector3(.95, -.72, -.21);
  bend.addScaledVector(axis, -bend.dot(axis)).normalize();
  const along = (upperLength ** 2 + distance ** 2 - lowerLength ** 2) / (2 * distance);
  const elbow = bend.multiplyScalar(Math.sqrt(Math.max(0, upperLength ** 2 - along ** 2))).addScaledVector(axis, along);
  const lower = axis.multiplyScalar(distance).sub(elbow);
  shoulder.quaternion.slerp(new Quaternion().setFromUnitVectors(down, elbow.normalize()), amount);
  lower.applyQuaternion(shoulder.quaternion.clone().invert()).normalize();
  forearm.quaternion.slerp(new Quaternion().setFromUnitVectors(down, lower), amount);
}

function attackPoseAt(time, attack, sequence, ready, profile, timing) {
  const { windup, active, recovery, projectile, motion } = attack;
  const setUp = motion === 'cleave' ? .07 : motion === 'thrust' ? -.08 : motion === 'kick' ? -.055 : 0;
  const chamber = windup * (timing?.chamber ?? (projectile ? .85 : mix(.68, .82, profile.load) + setUp));
  const release = timing ? windup * timing.release : chamber;
  const impact = windup + (projectile ? 0 : active * (sweeps.has(motion) ? .5 : .27));
  const followThrough = windup + active + recovery * mix(.12, .24, profile.load);
  const end = windup + active + recovery;
  const [from, to, amount] = time < chamber ? [ready, sequence.wind, progress(time, 0, chamber)]
    : time < impact ? [sequence.wind, sequence.hit, progress(time, release, impact)]
    : time < followThrough ? [sequence.hit, sequence.end, progress(time, impact, followThrough)]
    : [sequence.end, ready, progress(time, followThrough, end)];
  return from.map((value, index) => mix(value, to[index], smooth(amount)));
}

function poseAttack(rig, time, attack, profile) {
  const { chest, shoulders, forearms, thighs, shins, ankles, hands, head, pelvis, weapon, offhand, cape } = rig;
  if (attack.stance && rig.attackChoreography?.apply(rig, time, attack)) return;
  const sequence = attackPoses[attack.motion];
  if (!sequence) return;
  const { windup, active, recovery, motion, projectile } = attack;
  const aim = strikes.has(motion) || motion === 'cast' || motion === 'shoot' ? weaponStance(rig) : null;
  const end = windup + active + recovery;
  const right = shoulders[0].rotation;
  const ready = [right.x, right.y, right.z, forearms[0].rotation.x, chest.rotation.y, thighs[0].rotation.x];
  const timing = rig.attackChoreography?.timing[attack.pose];
  const values = attackPoseAt(time, attack, sequence, ready, profile, timing);
  const load = smooth(progress(time, 0, windup * .73));
  const release = smooth(progress(time, windup + active, end));
  const effort = load * (1 - release);
  const settle = 4 * release * (1 - release);
  const contact = smooth(progress(time, windup - Math.min(windup * .3, .12), windup + active * .33)) * (1 - release);
  const preparation = effort * (1 - smooth(progress(time, windup * .65, windup + active * .12)));
  const twist = (values[4] - ready[4]) * profile.brace;
  const step = Math.max(0, ready[5] - values[5]) * profile.brace;
  const kick = motion === 'kick';
  shoulders[0].rotation.set(...values.slice(0, 3));
  forearms[0].rotation.x = values[3];
  chest.rotation.y += twist * .79;
  pelvis.rotation.y += twist * .23 * (1 - preparation * .31);
  pelvis.rotation.z += (motion === 'bash' ? -.08 : .065) * effort;
  thighs[0].rotation.x -= step * (1 - preparation * .13);
  thighs[1].rotation.x += effort * .13 + step * .27 + preparation * profile.load * .085;
  const extension = smooth(progress(time, windup * .79, windup + active * .32));
  shins[0].rotation.x += step * (kick ? mix(1.35, -.075, extension) : mix(.86, .48, contact));
  shins[1].rotation.x += effort * (.13 + profile.weight * .21) + step * .24 + preparation * .1;
  ankles[0].rotation.x = -thighs[0].rotation.x - shins[0].rotation.x + (kick ? -.3 * contact : .12 * effort);
  ankles[1].rotation.x = -thighs[1].rotation.x - shins[1].rotation.x + .19 * contact;
  chest.rotation.x += effort * (kick ? -.2 : .07) + step * (kick ? -.12 : .27) - preparation * (.06 + profile.load * .07) + settle * profile.load * .047;
  head.rotation.y -= twist * .75;
  head.rotation.x -= step * .18 + settle * profile.load * .026;
  const counterweight = profile.carried ?? profile.shield;
  shoulders[1].rotation.x -= effort * (.28 - counterweight * .14 + step * .38);
  shoulders[1].rotation.y -= twist * .36;
  shoulders[1].rotation.z += effort * (.10 + step * .15);
  forearms[1].rotation.x -= effort * .21 + settle * counterweight * .063;
  hands[0].rotation.x += settle * profile.load * .085;
  if (cape) {
    cape.rotation.x += effort * .12 + contact * (.18 + step * .2) - settle * .065;
    cape.rotation.y -= twist * .23;
  }
  if (motion === 'bash') {
    const handIndex = offhand.name === 'offhand:none' ? 0 : 1;
    shoulders[handIndex].rotation.x = mix(shoulders[handIndex].rotation.x, -1.30, contact);
    forearms[handIndex].rotation.x = mix(forearms[handIndex].rotation.x, -.18, contact);
    if (handIndex === 0 && profile.bow) weapon.rotation.z -= .73 * contact;
    offhand.rotation.x += (profile.shield ? 1.29 : .54) * contact;
    offhand.rotation.y += .28 * contact;
  }
  const choreographed = rig.attackChoreography?.apply(rig, time, attack);
  if (motion === 'cast') {
    const cast = smooth(progress(time, windup * .76, windup)) * (1 - release);
    shoulders[1].rotation.x -= .76 * effort - .46 * cast;
    hands[0].rotation.x += -.25 * effort + .38 * cast;
    const pitch = mix(.92 + (timing?.windupPitch ?? 0), .15 + (timing?.contactPitch ?? 0), cast);
    weaponAim(rig, aim, -.08, pitch, -.11, effort * .78, timing?.contactPitch !== undefined);
  }
  if (motion === 'shoot') {
    const recoil = smooth(progress(time, windup, windup + active * .45)) * (1 - release);
    const draw = smooth(progress(time, windup * .3, windup * .86)) * (1 - smooth(progress(time, windup, windup + .065)));
    shoulders[0].rotation.x -= .09 * recoil;
    weaponAim(rig, aim, .08, 1.565, -.2, effort);
    weapon.userData.setDraw?.(draw);
    guideLeftHand(rig, new Vector3(0, -.024, -.11 - draw * .37 - recoil * .12), effort);
  }
  if (strikes.has(motion)) {
    if (motion !== 'thrust' && !choreographed) sampleSword(rig, time, attack, profile);
    const along = smooth(progress(time, windup, windup + active));
    const releaseAim = smooth(progress(time, windup - Math.min(.14, windup * .33), windup));
    const direction = motion === 'backcut' ? -1 : 1;
    const arc = attack.arc ?? 1;
    const yaw = sweeps.has(motion) ? direction * (mix(arc * .92, arc * .5, releaseAim) - along * arc) : -.1 * (1 - contact);
    const pitch = motion === 'cleave' ? mix(1.27, -.35, releaseAim) - along * .32
      : motion === 'thrust' ? mix(.34, .015, releaseAim) : .19 + .11 * (1 - releaseAim) - along * .21;
    const pitchOffset = mix(timing?.windupPitch ?? 0, timing?.contactPitch ?? 0, releaseAim);
    weaponAim(rig, aim, yaw, pitch + pitchOffset, direction * mix(.24, 1.21, along), effort,
      motion === 'cleave' || timing?.windupPitch !== undefined);
    if (profile.support && profile.emptyHand && !projectile) {
      guideLeftHand(rig, new Vector3(0, -.235, 0), effort * mix(.63, .97, profile.load));
    }
  }
}

function poseGuard(rig, profile, time, parry) {
  const lift = parry ? Math.sin(Math.PI * progress(time, 0, .46)) : 1;
  const shield = profile.shield;
  rig.chest.rotation.y -= (shield ? .18 + shield * .16 : .31) * lift;
  rig.head.rotation.y += .21 * lift;
  rig.shoulders[1].rotation.x -= (.46 + shield * .36) * lift;
  rig.shoulders[1].rotation.y -= (.43 + shield * .37) * lift;
  rig.forearms[1].rotation.x -= .32 * lift;
  if (shield) {
    rig.offhand.rotation.x += (1.22 + shield * .19) * lift;
    rig.offhand.rotation.y -= .16 * lift;
  }
  rig.shoulders[0].rotation.x -= .36 * lift;
  rig.forearms[0].rotation.x -= .47 * lift;
  rig.shins[0].rotation.x += .15 * lift;
  rig.shins[1].rotation.x += .18 * lift;
}

const reactions = {
  recoil:     { duration: .45, recoil: -.42, lean: -.09, spread: .48, brace: .25 },
  stagger:    { duration: .55, recoil: -.52, lean: -.24, spread: .63, brace: .45 },
  guardbreak: { duration: 1.2, recoil: -.29, lean: .26, spread: .66, brace: .64 },
  parried:    { duration: 2.6, recoil: -.16, lean: .49, spread: .31, brace: .71 },
  riposte:    { duration: 1.2, recoil: -.17, lean: .48, spread: .31, brace: .71 },
  victim:     { duration: 1.2, recoil: -.49, lean: .24, spread: .51, brace: .62 },
};

function poseReaction(rig, state, time, duration, profile) {
  const reaction = reactions[state];
  const t = progress(time, 0, duration > 0 ? duration : reaction.duration);
  const impulse = smooth(progress(t, 0, .17)) * (1 - smooth(progress(t, .17, .48)));
  const linger = smooth(progress(t, .12, .38)) * (1 - smooth(progress(t, .59, 1)));
  const recovery = smooth(progress(t, .46, .68)) * (1 - smooth(progress(t, .73, 1)));
  const bend = reaction.brace * (impulse * .67 + linger) * (.94 + profile.weight * .21);
  const turn = profile.stance < 0 ? -1 : 1;
  const shieldLost = state === 'guardbreak';
  rig.pelvis.rotation.y -= turn * impulse * .14;
  rig.chest.rotation.x += reaction.recoil * impulse + reaction.lean * linger + (reaction.lean > 0 ? -.085 : .11) * recovery;
  rig.chest.rotation.z += turn * bend * .19;
  rig.head.rotation.x += impulse * .3 - linger * .17;
  rig.shoulders[0].rotation.z -= reaction.spread * impulse + bend * .15;
  rig.shoulders[1].rotation.z += reaction.spread * impulse + bend * profile.shield * .21;
  rig.forearms[0].rotation.x -= linger * .45;
  rig.forearms[1].rotation.x -= linger * (shieldLost ? -.18 : .37);
  rig.shoulders[1].rotation.x += impulse * (shieldLost ? .47 : .095);
  rig.offhand.rotation.z += (shieldLost ? .29 : .09) * impulse;
  rig.hands[0].rotation.x += impulse * .21 + recovery * profile.load * .08;
  rig.thighs[0].rotation.x -= bend * .52;
  rig.thighs[1].rotation.x -= bend * .27;
  rig.shins[0].rotation.x += bend * .95;
  rig.shins[1].rotation.x += bend * .72;
  rig.ankles[0].rotation.x -= bend * (.43 - .07 * recovery);
  rig.ankles[1].rotation.x -= bend * .45;
}

function poseFall(rig, time, profile) {
  const collapse = smooth(progress(time, 0, .31 + profile.weight * .16));
  const fall = smooth(progress(time, .12, .68 + profile.weight * .20));
  const direction = profile.shield >= .48 ? -1 : 1;
  rig.body.rotation.z = direction * fall * 1.54;
  rig.pelvis.rotation.x += collapse * .23 * (1 - fall);
  rig.chest.rotation.x += .47 * collapse - .65 * fall;
  rig.head.rotation.x += collapse * .41;
  rig.head.rotation.z -= direction * fall * .26;
  rig.shoulders[0].rotation.z -= collapse * .78;
  rig.shoulders[1].rotation.z += collapse * .56;
  rig.forearms[0].rotation.x -= collapse * .41;
  rig.forearms[1].rotation.x -= collapse * .54;
  rig.thighs[0].rotation.x -= collapse * .87 - fall * .43;
  rig.thighs[1].rotation.x -= collapse * .56 - fall * .27;
  rig.shins[0].rotation.x += collapse * 1.14 - fall * .62;
  rig.shins[1].rotation.x += collapse * .85 - fall * .37;
  if (rig.cape) rig.cape.rotation.x += fall * .44;
}

export function applyMotion(rig, state, time, attack, actor) {
  const t = Math.max(0, time);
  const profile = rig.profile ?? neutralProfile;
  const fallen = state === 'dead' || state === 'dying';
  reset(rig, fallen ? 0 : (actor?.clock ?? t), profile);
  if (state === 'attack' && attack) {
    poseAttack(rig, t, attack, profile);
  } else if (state === 'walk') {
    poseWalk(rig, t, actor, profile);
  } else if (state === 'guard' || state === 'parry') {
    if (state === 'guard' && actor?.speed > .08) poseWalk(rig, t, actor, profile, true);
    poseGuard(rig, profile, t, state === 'parry');
  } else if (state === 'roll' || state === 'dodge' || state === 'backstep') {
    const arc = smooth(progress(t, 0, actor?.duration || .63));
    const tuck = Math.sin(Math.PI * arc);
    rig.body.rotation.x = state === 'roll' ? gaitCycle * arc : -.26 * tuck;
    rig.chest.rotation.x += .61 * tuck;
    for (let index = 0; index < 2; index++) {
      rig.thighs[index].rotation.x -= .87 * tuck;
      rig.shins[index].rotation.x += 1.39 * tuck;
      rig.forearms[index].rotation.x -= 1.13 * tuck;
    }
  } else if (fallen) {
    poseFall(rig, t, profile);
  } else if (Object.hasOwn(reactions, state)) {
    poseReaction(rig, state, t, actor?.duration, profile);
  }
  for (const { node, side, back } of rig.clothPanels ?? []) {
    const index = side === -1 ? 0 : 1;
    const leg = rig.thighs[index].rotation.x + rig.shins[index].rotation.x * .26;
    const skirt = back ? cap(leg, 0, .64) : cap(leg, -.88, 0);
    node.rotation.x = skirt * .53 + (back ? .115 : -.115);
    node.rotation.z = side * Math.abs(skirt) * .13;
  }
}
