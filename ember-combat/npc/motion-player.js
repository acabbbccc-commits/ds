const blendDuration = {
  attack: .085, walk: .14, idle: .14, guard: .11, parry: .075, backstep: .09, roll: .09,
  recoil: .062, stagger: .06, guardbreak: .075, parried: .075, victim: .08, dead: .075,
};

export function createMotionPlayer(rig, pose, ground) {
  const nodes = [
    rig.body, rig.pelvis, rig.chest, rig.head, rig.weapon, rig.offhand, rig.cape,
    ...rig.shoulders, ...rig.forearms, ...rig.hands, ...rig.thighs, ...rig.shins, ...rig.ankles,
    ...rig.clothPanels.map(panel => panel.node),
  ].filter(Boolean);
  const previous = nodes.map(node => node.quaternion.clone());
  let lastState;
  let lastAttack;
  let lastTime;
  let fade = 0;
  let duration = 0;
  let gaitPhase = 0;

  return (state, time, elapsed, attack, motion) => {
    const dt = Math.min(Math.max(elapsed, 0), .1);
    if (lastState !== undefined && (state !== lastState || attack !== lastAttack || time < lastTime)) {
      for (const [index, node] of nodes.entries()) previous[index].copy(node.quaternion);
      duration = blendDuration[state] ?? .09;
      fade = 0;
    }
    lastState = state;
    lastAttack = attack;
    lastTime = time;
    const stride = rig.profile.stride * rig.profile.scale * (state === 'guard' ? .64 : 1);
    gaitPhase = (gaitPhase + motion.distance / stride) % 1;
    pose(state, time, attack, { ...motion, gaitPhase });
    if (fade < duration) {
      fade = Math.min(fade + dt, duration);
      const phase = fade / duration;
      const mix = phase * phase * (3 - 2 * phase);
      for (const [index, node] of nodes.entries()) node.quaternion.slerp(previous[index], 1 - mix);
    }
    ground(state);
  };
}
