import { Matrix4, Vector3 } from 'three';
import { box, disposeMeshes, group, lathe, material, oval } from './mesh.js';
import { createArmor, createHeadgear } from './equipment.js';
import { createOffhand, createWeapon } from './weapons.js';
import { applyMotion } from './motions.js';
import { createMotionProfile } from './motion-profile.js';
import { createMotionPlayer } from './motion-player.js';
import { fitDetails } from './tailoring.js';

function footShape(ankle) {
  ankle.updateWorldMatrix(true, true);
  const inverse = ankle.matrixWorld.clone().invert();
  const position = new Vector3();
  const points = new Map();
  ankle.traverse(node => {
    if (!node.isMesh) return;
    const vertices = node.geometry.attributes.position;
    const transform = inverse.clone().multiply(node.matrixWorld);
    for (let index = 0; index < vertices.count; index++) {
      position.fromBufferAttribute(vertices, index).applyMatrix4(transform);
      const key = position.toArray().map(value => Math.round(value * 1e6)).join(',');
      if (!points.has(key)) points.set(key, position.toArray());
    }
  });
  const vertices = [...points.values()];
  return { vertices, flatHeight: Math.min(...vertices.map(([, y]) => y)) };
}

export function createNpcModel(npc, { battleColor } = {}) {
  const battle = battleColor !== undefined;
  const root = group();
  root.name = `npc:${npc.id}`;
  root.scale.set(npc.height / 1.8, npc.height / 1.8, npc.height / 1.8);
  const body = group(root);
  body.scale.x = npc.shape.width;
  const pelvis = group(body, 0, .895);
  const chest = group(pelvis);
  const head = group(chest, 0, .55);
  const shoulders = [];
  const forearms = [];
  const hands = [];
  const thighs = [];
  const shins = [];
  const ankles = [];
  const cloth = material(battleColor ?? npc.palette.cloth, .03, .86);
  const seam = material(npc.palette.metal, .08, .88);
  const leather = material(0x3d2d25, .03, .86);
  const neck = material(npc.loadout.head === 'skull' ? 0xb9b3a0 : npc.palette.skin);
  const bulge = npc.shape.build;
  if (battle) {
    box(pelvis, leather, .35 * bulge, .19, .23, 0, -.007);
    box(chest, cloth, .42 * bulge, .43, .27, 0, .26);
  } else {
    oval(pelvis, leather, .201 * bulge, .118, .136, 0, -.007);
    oval(chest, cloth, .194 * bulge, .236, .116, 0, .255);
    lathe(chest, leather, [[.086, .483], [.082, .53], [.07, .545]], .91);
    lathe(chest, neck, [[.06, .515], [.064, .559], [.06, .59]], .95);
  }
  for (const side of [-1, 1]) {
    const shoulder = group(chest, .226 * side * bulge, .424);
    const forearm = group(shoulder, 0, -.279);
    const hand = group(forearm, 0, -.28);
    const thigh = group(pelvis, side * .104 * bulge, -.044);
    const shin = group(thigh, 0, -.389);
    const ankle = group(shin, 0, -.366);
    ankle.name = side < 0 ? 'right-foot' : 'left-foot';
    if (battle) {
      box(shoulder, cloth, .16 * bulge, .29, .15, 0, -.118);
      box(forearm, seam, .11, .28, .11, 0, -.135);
      box(thigh, seam, .17 * bulge, .38, .18, 0, -.185);
      box(shin, leather, .135, .35, .14, 0, -.173);
      box(ankle, leather, .13, .085, .24, 0, -.055, .069);
    } else {
      lathe(shoulder, cloth, [[.063, -.283], [.071 * bulge, -.24], [.088 * bulge, -.095], [.073, -.04]], 1.05);
      oval(shoulder, cloth, .084, .086, .08, 0, -.044);
      oval(forearm, seam, .066, .078, .065, 0, -.025);
      lathe(forearm, leather, [[.045, -.261], [.066, -.22], [.069, -.08], [.057, -.044]], .95);
      oval(hand, leather, .058, .076, .05, 0, -.015, .008);
      oval(hand, leather, .028, .052, .022, side * -.04, -.005, .036);
      lathe(thigh, seam, [[.072, -.399], [.083, -.348], [.106 * bulge, -.126], [.107 * bulge, -.078], [.086, .018]], 1.05);
      oval(shin, leather, .075, .076, .075, 0, -.017);
      lathe(shin, seam, [[.053, -.383], [.064, -.32], [.076, -.174], [.069, -.065]], 1.12);
      oval(ankle, leather, .071, .056, .161, 0, -.026, .081);
      box(ankle, leather, .133, .028, .212, 0, -.068, .067);
    }
    shoulders.push(shoulder);
    forearms.push(forearm);
    hands.push(hand);
    thighs.push(thigh);
    shins.push(shin);
    ankles.push(ankle);
  }
  const profile = createMotionProfile(npc);
  const rig = { body, pelvis, chest, head, shoulders, forearms, hands, thighs, shins, ankles, clothPanels: [], profile };
  if (battle) {
    box(head, neck, .17, .17, .16, 0, .1, .015);
    box(head, seam, .197, .147, .192, 0, .174);
  } else {
    rig.cape = createArmor(rig, npc);
    const headgear = createHeadgear(head, npc);
    fitDetails(rig, npc, headgear);
  }
  rig.weapon = createWeapon(npc.loadout.weapon, npc.palette.trim, battle);
  hands[0].add(rig.weapon);
  rig.offhand = createOffhand(npc.loadout.offhand, npc.palette, battle);
  hands[1].add(rig.offhand);
  if (battle) root.traverse(node => {
    node.castShadow = false;
    node.receiveShadow = false;
  });
  const rootInverse = new Matrix4();
  const localJoint = new Matrix4();
  rig.footShapes = ankles.map(footShape);
  const bodyContacts = [
    [pelvis, [[-.19, 0, 0], [.19, 0, 0], [0, -.1, -.12]]],
    [chest, [[-.23, .33, 0], [.23, .33, 0], [0, .29, -.14]]],
    [head, [[-.116, .1, 0], [.116, .1, 0], [0, .24, -.02]]],
  ];
  const plants = ankles.map((ankle, index) => [ankle, rig.footShapes[index].vertices]);
  const fallContacts = [...plants, ...bodyContacts];
  rig.groundHeight = state => {
    const onGround = state === 'dead' || state === 'dying' || state === 'roll' ? fallContacts : plants;
    root.updateWorldMatrix(true, false);
    rootInverse.copy(root.matrixWorld).invert();
    let floor = Infinity;
    for (const [joint, points] of onGround) {
      joint.updateWorldMatrix(true, false);
      const m = localJoint.multiplyMatrices(rootInverse, joint.matrixWorld).elements;
      for (const [x, y, z] of points) floor = Math.min(floor, m[1] * x + m[5] * y + m[9] * z + m[13]);
    }
    return floor;
  };
  const ground = state => { body.position.y -= rig.groundHeight(state); };
  const apply = (state, time, attack, actor) => applyMotion(rig, state, time, attack, actor);
  const pose = (state, time, attack, actor) => {
    apply(state, time, attack, actor);
    ground(state);
  };
  const play = createMotionPlayer(rig, apply, ground);
  pose('idle', 0);
  return { root, profile, pose, play, dispose: () => disposeMeshes(root) };
}
