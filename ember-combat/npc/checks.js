import { Box3, Vector3 } from 'three';
import { armorNames, headNames } from './equipment.js';
import { motionNames } from './motions.js';
import { references } from './references.js';
import { offhands, weapons } from './weapons.js';

export function checkNpc(npc, model) {
  const { root, pose } = model;
  const { loadout, reference, combat } = npc;
  const meshes = [];
  root.traverse(node => {
    if (node.isMesh) meshes.push(node);
  });
  pose('idle', 0);
  const size = new Box3().setFromObject(root).getSize(new Vector3());
  const geometry = meshes.length >= 25 && size.toArray().every(value => Number.isFinite(value) && value > 0)
    && size.y >= npc.height * .72 && size.y <= npc.height * 1.8 && Boolean(references[reference]?.image);
  const mounted = (kind, id) => {
    const node = root.getObjectByName(`${kind}:${id}`);
    return !!node?.parent && (node.children.length > 0 || id === 'none');
  };
  const equipment = [
    ['armor', loadout.armor, armorNames], ['headgear', loadout.head, headNames],
    ['weapon', loadout.weapon, weapons], ['offhand', loadout.offhand, offhands],
  ].every(([kind, id, catalog]) => Object.hasOwn(catalog, id) && mounted(kind, id));
  const getPose = (state, time, attack) => {
    pose(state, time, attack);
    root.updateMatrixWorld(true);
    return meshes.flatMap(node => node.matrixWorld.toArray());
  };
  const framesChange = frames => frames.every(frame => frame.every(Number.isFinite))
    && frames.slice(1).every(frame => frame.some((value, index) => Math.abs(value - frames[0][index]) > .005));
  const motion = combat.attacks.length >= 3 && new Set(combat.attacks.map(move => move.id)).size === combat.attacks.length
    && framesChange([getPose('walk', 0), getPose('walk', .31)])
    && combat.attacks.every(attack => {
      const { windup, active, recovery } = attack;
      return Object.hasOwn(motionNames, attack.motion)
        && [windup, active, recovery, attack.reach, attack.damage].every(n => n > 0 && Number.isFinite(n))
        && framesChange([
          getPose('attack', 0, attack),
          getPose('attack', windup, attack),
          getPose('attack', windup + active, attack),
          getPose('attack', windup + active + recovery * .45, attack),
        ]);
    });
  pose('idle', 0);
  return [
    { name: '3Dモデル', pass: geometry, detail: `立体形状・参照画像キー・${meshes.length}メッシュ` },
    { name: 'モーション', pass: motion, detail: `歩行・攻撃${combat.attacks.length}技の構え、判定、後隙` },
    { name: '装備', pass: equipment, detail: '胴・頭・武器・副装備の参照と装着' },
  ];
}
