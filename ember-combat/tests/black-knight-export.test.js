import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BLACK_KNIGHT_ATTACKS } from '../src/data/black-knight.js';
test('standalone GLB loads with twelve playable clips and animated root/weapon transforms', async () => {
  const file = await readFile(new URL('../../reference/models/black_knight.glb', import.meta.url));
  const gltf = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '');
  assert.equal(gltf.animations.length, 12);
  for (const [id, move] of Object.entries(BLACK_KNIGHT_ATTACKS)) {
    const clip = gltf.animations.find(c => c.name === id);
    assert.ok(clip);
    assert.ok(Math.abs(clip.duration - move.duration) < 0.00001);
    const root = gltf.scene.getObjectByName('BlackKnight');
    const weapon = gltf.scene.getObjectByName('BlackKnight_weapon');
    assert.ok(root && weapon);
    const mixer = new THREE.AnimationMixer(gltf.scene);
    const action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    mixer.setTime(0.03);
    const before = weapon.quaternion.clone();
    mixer.setTime(move.windup + move.active * 0.65);
    assert.ok(before.angleTo(weapon.quaternion) > 0.1, `${ id } must have actual weapon animation`);
    if (id === 'running') {
      assert.ok(root.position.z > 3, 'running root motion must be baked');
    }
    mixer.stopAllAction();
    mixer.uncacheRoot(gltf.scene);
  }
  let meshes = 0;
  gltf.scene.traverse(o => {
    if (o.isMesh) {
      meshes++;
    }
  });
  assert.ok(meshes > 80);
});
