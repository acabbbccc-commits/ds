import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { CombatWorld } from '../src/combat/world.js';
import { Rig } from '../src/render/rig.js';
import {
  WEAPONS,
  SHIELDS
} from '../src/data/weapons.js';
import { attackFrame } from '../src/combat/attack-motion.js';
const baseline = JSON.parse(await readFile(new URL('../qa/equipment-motion/baseline-comparison.json', import.meta.url), 'utf8'));
const balderSwordPowers = { thrust: 280, doubleThrust: 280, heavySlash: 320, doubleSlash: 250, tripleSlash: 250 };
const rebalancedPowers = {
  balderSword: balderSwordPowers,
  balderRapier: { quickThrust: 250, doubleThrust: 250 },
  balderCrossbow: { ...balderSwordPowers, shot: 260 }
};
test('58 enemy actions match reference poses, adjusted rapier timing, and rebalanced Balder power', () => {
  assert.equal(baseline.rows.length, 58);
  for (const row of baseline.rows) {
    const w = new CombatWorld({ encounter: row.type });
    const a = w.enemies[0];
    a.id = row.actorId;
    if (row.type === 'blackKnight') {
      w.startBlackKnightAttack(a, row.id);
    } else {
      w.startKnightAttack(a, row.id);
    }
    assert.equal(SHIELDS[a.shield].cut, row.beforeShield.cut);
    assert.equal(SHIELDS[a.shield].stability, row.beforeShield.stability);
    const timeScale = row.type === 'balderRapier' ? 2 : 1;
    for (const [key, value] of Object.entries(row.before)) {
      const expected = key === 'ar' ? rebalancedPowers[row.type]?.[row.id] ?? value :
        ['windup', 'active', 'recovery', 'duration', 'parryOpen', 'parryClose'].includes(key) ? value * timeScale : value;
      assert.equal(a.data[key], expected, `${ row.type }/${ row.id }: ${ key }`);
    }
    const rig = new Rig(a);
    for (const pose of row.poses) {
      a.time = pose.time * timeScale;
      rig.update(0, pose.time);
      for (const [key, expected] of Object.entries(pose.before)) {
        for (const field of ['position', 'quaternion']) {
          const delta = Math.max(...rig[key][field].toArray().map((value, i) => Math.abs(value - expected[field][i])));
          if (delta > 0.000001 && a.twoHand && (['rArm', 'rElbow', 'lArm', 'lElbow', 'weapon'].includes(key) && field === 'quaternion' || key === 'shield')) {
            rig.root.updateMatrixWorld(true);
            const grip = rig.weapon.localToWorld(new THREE.Vector3(...WEAPONS[a.weapon].grip.offhand));
            assert.ok(rig.lHand.getWorldPosition(new THREE.Vector3()).distanceTo(grip) < 0.000001);
            assert.equal(rig.shield.parent, rig.shieldBack);
          } else if (delta > 0.000001 && key === 'weapon' && field === 'quaternion' && ['overhead', 'underhand'].includes(attackFrame(a.data, a.time).motion)) {
            rig.root.updateMatrixWorld(true);
            const tip = rig.weapon.localToWorld(new THREE.Vector3(0, 0, WEAPONS[a.weapon].length));
            assert.ok(tip.y >= a.y + 0.02, 'normalized-scale floor correction must keep the blade above ground');
          } else {
            assert.ok(delta <= 0.000001, `${ row.type }/${ row.id }/${ pose.phase }: ${ key }.${ field } changed by ${ delta }`);
          }
        }
      }
    }
    rig.dispose();
  }
});

