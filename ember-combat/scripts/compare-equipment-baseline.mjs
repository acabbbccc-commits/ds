import {
  readFile,
  writeFile
} from 'node:fs/promises';
import { SHIELDS as OLD_SHIELDS } from '../qa/equipment-motion/baseline-source/src/data/combat.js';
import { CombatWorld as OldWorld } from '../qa/equipment-motion/baseline-source/src/combat/world.js';
import { Rig as OldRig } from '../qa/equipment-motion/baseline-source/src/render/rig.js';
import { KNIGHT_ATTACKS as OLD_KNIGHTS } from '../qa/equipment-motion/baseline-source/src/data/knights.js';
import { BLACK_KNIGHT_ATTACKS as OLD_BLACK } from '../qa/equipment-motion/baseline-source/src/data/black-knight.js';
import { CombatWorld } from '../src/combat/world.js';
import { Rig } from '../src/render/rig.js';
const rows = [];
const keys = [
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
];
for (const [type, moves] of Object.entries({
    blackKnight: OLD_BLACK,
    ...OLD_KNIGHTS
  })) {
  for (const id of Object.keys(moves)) {
    const worlds = [
      new OldWorld({ encounter: type }),
      new CombatWorld({ encounter: type })
    ];
    const rigs = worlds.map((w, i) => {
      const a = w.enemies[0];
      if (type === 'blackKnight') {
        w.startBlackKnightAttack(a, id);
      } else {
        w.startKnightAttack(a, id);
      }
      return i ? new Rig(a) : new OldRig(a);
    });
    const old = worlds[0].enemies[0];
    const current = worlds[1].enemies[0];
    const poses = [];
    for (const [stage, d] of (old.data.windows || [old.data]).entries()) {
      for (const [phase, time] of Object.entries({
          prepare: (d.poseStart || 0) + (d.windup - (d.poseStart || 0)) * 0.7,
          start: d.windup,
          middle: d.windup + d.active * 0.5,
          end: d.windup + d.active - 0.000001,
          recover: d.windup + d.active + d.recovery * 0.5
        })) {
        const snapshots = rigs.map(r => {
          r.actor.time = time;
          r.update(0, time);
          r.root.updateMatrixWorld(true);
          return Object.fromEntries(keys.map(k => [
            k,
            {
              position: r[k].position.toArray(),
              quaternion: r[k].quaternion.toArray()
            }
          ]));
        });
        const differences = keys.flatMap(key => ['position', 'quaternion'].flatMap(field => {
          const delta = Math.max(...snapshots[0][key][field].map((v, i) => Math.abs(v - snapshots[1][key][field][i])));
          return delta > 0.000001 ? [{
              key,
              field,
              delta
            }] : [];
        }));
        poses.push({
          stage: stage + 1,
          phase,
          time,
          before: snapshots[0],
          after: snapshots[1],
          differences
        });
      }
    }
    rows.push({
      type,
      id,
      actorId: old.id,
      beforeShield: {
        cut: OLD_SHIELDS[old.shield].cut,
        stability: OLD_SHIELDS[old.shield].stability
      },
      before: {
        windup: old.data.windup,
        active: old.data.active,
        recovery: old.data.recovery,
        duration: old.data.duration,
        ar: old.data.ar,
        poise: old.data.poise
      },
      after: {
        windup: current.data.windup,
        active: current.data.active,
        recovery: current.data.recovery,
        duration: current.data.duration,
        ar: current.data.ar,
        poise: current.data.poise
      },
      poses
    });
    rigs.forEach(r => r.dispose());
  }
}
const comparison = {
  commit: (await readFile('qa/equipment-motion/baseline-source/commit.txt', 'utf8')).trim(),
  method: 'Both versions start through the normal enemy attack API; static phase sampling uses identical clocks and actor IDs',
  rows
};
await writeFile('qa/equipment-motion/baseline-comparison.json', JSON.stringify(comparison, null, 2));
const summary = {};
for (const row of rows) {
  for (const pose of row.poses) {
    for (const diff of pose.differences) {
      const key = `${ row.type }/${ diff.key }/${ diff.field }`;
      summary[key] = Math.max(summary[key] || 0, diff.delta);
    }
  }
}
console.log(JSON.stringify(summary, null, 2));
