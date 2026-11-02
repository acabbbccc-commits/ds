import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createWitchModel } from '../../boss.js';
import { createWitch2Model, WITCH2_MODEL } from '../../models/witch2.js';
import { createCharacter, disposeGroup } from '../characters.js';
import { CHARACTER_MODELS, validateScene } from '../dialogue.js';
import { readFileSync } from 'node:fs';

test('witch2 changes Selene materials without changing geometry or other instances', () => {
  const original = createWitchModel({ THREE });
  const variant = createWitch2Model({ THREE });
  const meshes = root => {
    const result = [];
    root.traverse(object => { if (object.isMesh) result.push(object); });
    return result;
  };
  const baseMeshes = meshes(original);
  const variantMeshes = meshes(variant);
  assert.equal(variant.userData.displayName, '魔女2');
  assert.equal(variantMeshes.length, baseMeshes.length);
  for (const [index, mesh] of variantMeshes.entries()) {
    assert.deepEqual(mesh.geometry.parameters, baseMeshes[index].geometry.parameters);
    assert.notEqual(mesh.material, baseMeshes[index].material);
    assert.notEqual(mesh.material.color.getHex(), baseMeshes[index].material.color.getHex());
  }
  variantMeshes[0].material.color.set(0);
  assert.equal(baseMeshes[0].material.color.getHex(), 2365235);
  assert.equal(WITCH2_MODEL.palette.cloth, 0x521c2c);
  disposeGroup(original);
  disposeGroup(variant);
});

test('registered witch2 supports cutscene poses and existing model animation hooks', () => {
  assert.ok(CHARACTER_MODELS.includes('witch2'));
  const scene = JSON.parse(readFileSync(new URL('../data/zz-witch-temple.json', import.meta.url), 'utf8'));
  scene.characters.witch.model = 'witch2';
  scene.characters.witch.name = '魔女2';
  validateScene(scene);
  const character = createCharacter(scene.characters.witch, scene.characters.player);
  for (const standing of [0, 0.5, 1]) {
    character.update(1, true, { standing });
    character.root.updateMatrixWorld(true);
    character.root.traverse(object => assert.ok(object.matrixWorld.elements.every(Number.isFinite)));
  }
  character.root.userData.update(1, { state: 'attack', time: 0.5, data: { windup: 1 } }, { stage: 'cast' });
  character.root.updateMatrixWorld(true);
  character.root.traverse(object => assert.ok(object.matrixWorld.elements.every(Number.isFinite)));
  disposeGroup(character.root);
});
