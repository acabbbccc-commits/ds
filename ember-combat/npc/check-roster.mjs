import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { Box3, Vector3 } from 'three';
import { NPC_STATUS } from '../patch10.js';
import { checkNpc } from './checks.js';
import { specialTypes } from './combat.js';
import { createNpcModel } from './model.js';
import { walkDuration } from './motions.js';
import { NPCS } from './registry.js';
import { referenceImage, references } from './references.js';
import { motionReferences } from './video-references.js';
import { videoSamples } from './video-samples.js';

assert.equal(NPCS.length, 33);
assert.equal(Object.keys(NPC_STATUS).length, NPCS.length);
assert.equal(new Set(NPCS.map(npc => npc.id)).size, NPCS.length);
assert.equal(NPCS.reduce((sum, npc) => sum + npc.combat.attacks.length, 0), 99);
const specials = NPCS.flatMap(npc => npc.specialActions);
assert.equal(specials.length, 49);
assert.equal(specials.filter(move => move.specialType === 'magic').length, 11);
assert.equal(specials.filter(move => move.specialType === 'ranged').length, 2);
assert.ok(specials.every(move => Object.hasOwn(specialTypes, move.specialType)));
assert.ok(specials.filter(move => move.projectile).every(move => move.effect && motionReferences[move.reference]), 'Ranged effects have valid references');
for (const key of Object.keys(references)) {
  const bytes = await readFile(referenceImage(key));
  assert.ok(bytes.length > 1024 && bytes.readUInt16BE(0) === 0xffd8 && bytes.readUInt16BE(bytes.length - 2) === 0xffd9, key);
}
for (const clip of Object.values(videoSamples)) {
  assert.ok(motionReferences[clip.source]?.data);
  assert.equal(clip.samples[0].t, 0);
  assert.equal(clip.samples.at(-1).t, 1);
  assert.ok(clip.samples.every((frame, index) => index === 0 || frame.t > clip.samples[index - 1].t));
}

function checkMotion(npc, model) {
  const { root, pose, play, profile } = model;
  const meshes = [];
  root.traverse(node => {
    if (node.isMesh) meshes.push(node);
  });
  const readPose = () => {
    root.updateMatrixWorld(true);
    return meshes.flatMap(node => node.matrixWorld.toArray());
  };
  const clock = { clock: .23 };
  const snapshot = (state, time, attack, actor = clock) => {
    pose(state, time, attack, actor);
    return readPose();
  };
  const difference = (left, right) => left.reduce((worst, value, index) => Math.max(worst, Math.abs(value - right[index])), 0);
  const stand = snapshot('idle', 0);
  const gait = walkDuration(profile);
  assert.ok(difference(snapshot('walk', 0), snapshot('walk', gait)) < 1e-8, `${npc.id} walk wraps`);
  const foot = root.getObjectByName('right-foot');
  const plantedAt = phase => {
    root.position.z = phase * profile.stride * profile.scale;
    pose('walk', 0, undefined, { ...clock, gaitPhase: phase });
    return foot.getWorldPosition(new Vector3());
  };
  assert.ok(plantedAt(.16).distanceTo(plantedAt(.31)) < .11, `${npc.id} stance foot slides`);
  root.position.z = 0;

  const weapon = root.getObjectByName(`weapon:${npc.loadout.weapon}`);
  const bowString = weapon.getObjectByName('bow-string');
  const leftHand = root.getObjectByName(`offhand:${npc.loadout.offhand}`).parent;
  const joints = [weapon, leftHand.parent, leftHand.parent.parent];
  const previous = joints.map(joint => joint.quaternion.clone());
  for (const attack of npc.combat.attacks) {
    const label = `${npc.id} ${attack.motion}`;
    const end = attack.windup + attack.active + attack.recovery;
    assert.ok(difference(snapshot('attack', 0, attack), stand) < 1e-8, `${label} enters from the ready pose`);
    assert.ok(difference(snapshot('attack', end, attack), stand) < 1e-8, `${label} returns to the ready pose`);
    for (const boundary of [attack.windup, attack.windup + attack.active]) {
      const before = snapshot('attack', boundary - .0001, attack);
      const after = snapshot('attack', boundary + .0001, attack);
      assert.ok(difference(before, after) < .025, `${label} jumps at ${boundary}`);
    }
    for (let frame = 0; frame <= 500; frame++) {
      pose('attack', end * frame / 500, attack, clock);
      for (const [index, joint] of joints.entries()) {
        assert.ok(frame === 0 || previous[index].angleTo(joint.quaternion) < .24, `${label} weapon or support arm snaps`);
        previous[index].copy(joint.quaternion);
      }
    }
    if (attack.motion === 'thrust') {
      pose('attack', attack.windup + attack.active * .32, attack);
      const forward = weapon.localToWorld(new Vector3(0, 1, 0)).sub(weapon.getWorldPosition(new Vector3())).normalize();
      assert.ok(forward.z > .94, `${label} points forward on contact`);
    }
    if (attack.motion === 'shoot') {
      assert.ok(bowString, label);
      pose('attack', attack.windup, attack);
      const drawn = bowString.position.z;
      pose('attack', attack.windup + .065, attack);
      assert.ok(bowString.position.z - drawn > .16, `${label} releases the string`);
    }
  }

  for (const [state, duration] of [['recoil', .45], ['stagger', .55], ['guardbreak', 1.2], ['parried', 2.6], ['victim', 1.2], ['dead', 1.2]]) {
    const reaction = snapshot(state, duration * .31, undefined, { ...clock, duration });
    assert.ok(difference(reaction, stand) > .04, `${npc.id} ${state} changes pose`);
    assert.ok(reaction.every(Number.isFinite), `${npc.id} ${state} is finite`);
  }
  assert.ok(difference(snapshot('dead', 1), snapshot('dead', 2)) < 1e-8, `${npc.id} rests after falling`);

  const movement = { ...clock, speed: 0, distance: 0 };
  play('idle', 0, .016, undefined, movement);
  const standing = readPose();
  play('guard', 0, 0, undefined, movement);
  assert.ok(difference(standing, readPose()) < 1e-8, `${npc.id} guard starts from current pose`);
  for (let frame = 1; frame <= 9; frame++) play('guard', frame * .016, .016, undefined, movement);
  assert.ok(difference(readPose(), snapshot('guard', 0)) < 1e-8, `${npc.id} blends into guard`);
}

function checkBattleModel(npc) {
  const model = createNpcModel(npc, { battleColor: 0x6c8bcb });
  try {
    const { root } = model;
    const weapon = root.getObjectByName(`weapon:${npc.loadout.weapon}`);
    const offhand = root.getObjectByName(`offhand:${npc.loadout.offhand}`);
    assert.ok(weapon?.parent && offhand?.parent, `${npc.id} battle equipment`);
    const bounds = new Box3().setFromObject(weapon).getSize(new Vector3());
    assert.ok(bounds.toArray().every(Number.isFinite) && bounds.length() > .3, `${npc.id} battle weapon size`);
    root.traverse(node => {
      if (node.isMesh) assert.ok(node.geometry.attributes.position.array.every(Number.isFinite), `${npc.id} battle mesh`);
    });
  } finally {
    model.dispose();
  }
}

const output = [
  '| NPC | 3Dモデル | モーション | 装備 |',
  '| --- | --- | --- | --- |',
];
for (const npc of NPCS) {
  assert.match(npc.id, /^[a-z]+(?:-[a-z]+)*$/);
  await access(new URL(`./${npc.id}/npc.js`, import.meta.url));
  const { specialActions } = await import(`./${npc.id}/special.js`);
  const status = NPC_STATUS[npc.id];
  assert.deepEqual(Object.values(specialActions), status.specialActions);
  assert.ok(status.specialActions.every(move => npc.combat.attacks.includes(move)));
  assert.ok([status.maxHp, status.maxStamina, status.maxPoise, status.attackPower, status.moveSpeed, status.soulReward]
    .every(value => Number.isFinite(value) && value > 0));
  const model = createNpcModel(npc);
  try {
    const checks = checkNpc(npc, model);
    checkMotion(npc, model);
    checkBattleModel(npc);
    const marks = checks.map(({ name, pass }) => {
      assert.ok(pass, `${npc.id}: ${name}`);
      return '合格';
    });
    output.push(`| [${npc.name}](preview_npc.html#${npc.id}) | ${marks.join(' | ')} |`);
  } finally {
    model.dispose();
  }
}
console.log(output.join('\n'));
