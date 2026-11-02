import {
  writeFile,
  readFile,
  readdir
} from 'node:fs/promises';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { Rig } from '../src/render/rig.js';
import { WEAPONS } from '../src/data/weapons.js';
import { ARMOR_SETS } from '../src/data/equipment.js';
import { equipmentCases } from './equipment-cases.mjs';
import { caseWorld } from './equipment-audit.mjs';
const root = new URL('../', import.meta.url);
const out = new URL('../qa/equipment-motion/', import.meta.url);
const rows = [];
for (const c of equipmentCases().filter(c => c.hands === 'two')) {
  for (const armorId of Object.keys(ARMOR_SETS)) {
    const f = caseWorld({
      ...c,
      armorId
    });
    const rig = new Rig(f.a);
    const reference = new Rig(f.a);
    const s = f.stage;
    reference.solveOffhand = () => {
    };
    const times = {
      prepare: s.poseStart || 0,
      start: s.windup,
      middle: s.windup + s.active * 0.5,
      end: s.windup + s.active - 0.000001,
      recover: s.windup + s.active + s.recovery * 0.5,
      return: f.a.duration + 0.000001
    };
    for (const [phase, time] of Object.entries(times)) {
      if (phase === 'return') {
        f.w.setState(f.a, 'idle');
      } else {
        f.a.time = time;
      }
      reference.update(0, time);
      rig.update(0, time);
      rig.root.updateMatrixWorld(true);
      const target = rig.weapon.localToWorld(new THREE.Vector3(...WEAPONS[c.weaponId].grip.offhand));
      const error = target.distanceTo(rig.lHand.getWorldPosition(new THREE.Vector3()));
      const bladeAngle = rig.weapon.getWorldQuaternion(new THREE.Quaternion()).angleTo(reference.weapon.getWorldQuaternion(new THREE.Quaternion()));
      const mainHandShift = rig.rHand.getWorldPosition(new THREE.Vector3()).distanceTo(reference.rHand.getWorldPosition(new THREE.Vector3()));
      const tipHeight = WEAPONS[c.weaponId].length ? rig.weapon.localToWorld(new THREE.Vector3(0, 0, WEAPONS[c.weaponId].length)).y - f.a.y : null;
      const shieldBack = rig.shield.parent === rig.shieldBack;
      rows.push({
        ...c,
        armorId,
        phase,
        time,
        error,
        bladeAngle,
        mainHandShift,
        tipHeight,
        shieldBack,
        ok: error < 0.000001 && bladeAngle < 0.000001 && shieldBack && (tipHeight === null || tipHeight >= 0)
      });
    }
    rig.dispose();
    reference.dispose();
  }
}
const hash = createHash('sha256');
async function walk(dir) {
  for (const entry of (await readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const url = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dir);
    if (entry.isDirectory()) {
      await walk(url);
    } else {
      hash.update(decodeURIComponent(url.pathname.slice(root.pathname.length)).replaceAll('/', '\\'));
      hash.update(await readFile(url));
    }
  }
}
await walk(new URL('src/', root));
const result = {
  sourceHash: hash.digest('hex'),
  authorization: 'User approved correcting bilateral grips and recording arm-pose changes on 2026-10-28.',
  method: 'Normal startMove API, both actor roles, all six armor sets; six static phases. Blade orientation is compared to the same authored pose before the final bilateral IK layer. This is a geometric audit, not a substitute for browser visual review.',
  initialObservation: {
    samples: 1150,
    over10cm: 1122,
    maxError: 0.475028508982944,
    source: 'prior-grip-rig.js / prior-grip-knight-motion.js / prior-grip-motion-registry.js'
  },
  samples: rows.length,
  maxGripError: Math.max(...rows.map(r => r.error)),
  maxBladeAngle: Math.max(...rows.map(r => r.bladeAngle)),
  maxMainHandShift: Math.max(...rows.map(r => r.mainHandShift)),
  failures: rows.filter(r => !r.ok),
  rows
};
await writeFile(new URL('grip-corrections.json', out), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({
  samples: result.samples,
  maxGripError: result.maxGripError,
  maxBladeAngle: result.maxBladeAngle,
  maxMainHandShift: result.maxMainHandShift,
  failures: result.failures.length
}));
if (result.failures.length) {
  process.exitCode = 1;
}
