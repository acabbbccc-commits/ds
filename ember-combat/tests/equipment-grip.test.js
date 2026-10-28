import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {WEAPONS} from '../src/data/weapons.js';
import {ARMOR_SETS} from '../src/data/equipment.js';
import {Rig} from '../src/render/rig.js';
import {equipmentCases} from '../scripts/equipment-cases.mjs';
import {caseWorld} from '../scripts/equipment-audit.mjs';

test('both fixed-length arms reach every two-handed grip without changing blade direction',()=>{
  for(const c of equipmentCases().filter(c=>c.hands==='two'))for(const armorId of Object.keys(ARMOR_SETS)){
    const f=caseWorld({...c,armorId}),r=new Rig(f.a),reference=new Rig(f.a),s=f.stage;
    reference.solveOffhand=()=>{};
    for(const time of [s.poseStart||0,s.windup,s.windup+s.active*.5,s.windup+s.active-1e-6,s.windup+s.active+s.recovery*.5]){
      f.a.time=time;reference.update(0,time);r.update(0,time);r.root.updateMatrixWorld(true);
      const grip=r.weapon.localToWorld(new THREE.Vector3(...WEAPONS[c.weaponId].grip.offhand));
      assert.ok(r.lHand.getWorldPosition(new THREE.Vector3()).distanceTo(grip)<1e-6,`${c.key}/${armorId}/${time}: offhand grip`);
      assert.ok(r.weapon.getWorldQuaternion(new THREE.Quaternion()).angleTo(reference.weapon.getWorldQuaternion(new THREE.Quaternion()))<1e-6,`${c.key}: blade orientation`);
      assert.equal(r.shield.parent,r.shieldBack,`${c.key}: shield must stay on back`);
      for(const side of ['r','l']){
        const shoulder=r[`${side}Arm`].getWorldPosition(new THREE.Vector3()),elbow=r[`${side}Elbow`].getWorldPosition(new THREE.Vector3()),hand=r[`${side}Hand`].getWorldPosition(new THREE.Vector3());
        assert.ok(Math.abs(shoulder.distanceTo(elbow)-.35)<1e-6);
        assert.ok(Math.abs(elbow.distanceTo(hand)-.30)<1e-6);
      }
    }
    r.dispose();reference.dispose();
  }
});
