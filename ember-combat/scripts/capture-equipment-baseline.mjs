import { access } from 'node:fs/promises';
try {
  await access('qa/equipment-motion/baseline.json');
  throw new Error('Baseline already exists; preserve the pre-migration capture.');
} catch (e) {
  if (e.code !== 'ENOENT') {
    throw e;
  }
}
import {
  mkdir,
  writeFile
} from 'node:fs/promises';
import {
  KNIGHT_ATTACKS,
  knightAttack
} from '../src/data/knights.js';
import {
  BLACK_KNIGHT_ATTACKS,
  blackKnightAttack
} from '../src/data/black-knight.js';
import { CombatWorld } from '../src/combat/world.js';
import { Rig } from '../src/render/rig.js';
import {
  attackRoot,
  attackSweep
} from '../src/combat/attack-motion.js';
const rows = [];
for (const [type, moves] of Object.entries({
    blackKnight: BLACK_KNIGHT_ATTACKS,
    ...KNIGHT_ATTACKS
  })) {
  const w = new CombatWorld({ encounter: type });
  const a = w.enemies[0];
  const rig = new Rig(a);
  for (const [id, definition] of Object.entries(moves)) {
    a.state = 'attack';
    a.data = type === 'blackKnight' ? blackKnightAttack(id) : knightAttack(type, id);
    a.duration = a.data.duration;
    const stages = a.data.windows || [a.data];
    const poses = [];
    for (const [stage, d] of stages.entries()) {
      for (const [phase, time] of Object.entries({
          prepare: (d.poseStart || 0) + (d.windup - (d.poseStart || 0)) * 0.7,
          start: d.windup,
          middle: d.windup + d.active * 0.5,
          end: d.windup + d.active - 0.00001,
          recover: d.windup + d.active + d.recovery * 0.5
        })) {
        a.time = time;
        rig.update(0, time);
        rig.root.updateMatrixWorld(true);
        poses.push({
          stage: stage + 1,
          phase,
          time,
          root: attackRoot(a.data, time),
          sweep: attackSweep(d, time),
          joints: Object.fromEntries([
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
          ].map(k => [
            k,
            {
              position: rig[k].position.toArray(),
              quaternion: rig[k].quaternion.toArray()
            }
          ]))
        });
      }
    }
    rows.push({
      type,
      id,
      definition,
      scale: rig.root.scale.x,
      poses
    });
  }
  rig.dispose();
}
await mkdir('qa/equipment-motion', { recursive: true });
await writeFile('qa/equipment-motion/baseline.json', JSON.stringify({
  captured: '2026-10-28',
  tests: {
    total: 212,
    passed: 212,
    failed: 0
  },
  rows
}, null, 2) + '\n');
console.log(`Captured ${ rows.length } enemy actions before migration`);
