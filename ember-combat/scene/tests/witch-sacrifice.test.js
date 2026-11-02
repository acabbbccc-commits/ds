import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { CutsceneStage } from '../stage.js';
import { validateScene } from '../dialogue.js';
import { disposeGroup } from '../characters.js';

const scene = JSON.parse(readFileSync(new URL('../data/zzzz-witch-sacrifice.json', import.meta.url), 'utf8'));

test('scene 6 preserves the requested conversation and validates replacement timing', () => {
  validateScene(scene);
  assert.equal(scene.order, 6);
  assert.deepEqual(scene.dialogue.map(line => [line.speaker, line.text]), [
    ['player', '娘はどこだ'], ['witch', 'お前が倒した兵士たちが...'],
    ['player', '...'], ['witch', 'そして私が最後の贄だ...'], ['player', '!!']
  ]);
  assert.equal(scene.characters.witch.pose, 'kneeling');
  assert.equal(scene.characters.witch.lookAt, 'player');
  assert.equal(scene.characters.player.lookAt, 'witch');
  assert.equal(scene.ending.blackoutDuration, 1);
  for (const change of [
    action => { action.model = 'missing'; },
    action => { action.blackoutDuration = 0; },
    action => { action.duration = action.fallDuration; }
  ]) {
    const invalid = structuredClone(scene);
    change(invalid.ending);
    assert.throws(() => validateScene(invalid), /演出/);
  }
});

test('the witch falls, is replaced during exactly one second of blackout, and replay resets', () => {
  const stage = Object.assign(Object.create(CutsceneStage.prototype), {
    renderer: {
      domElement: { clientWidth: 1440, clientHeight: 900 },
      setScissorTest() {}, setViewport() {}, clear() {}, render() {}
    },
    scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(),
    cast: new Map(), castGroup: new THREE.Group(),
    effects: { clear() {}, update() {} }, fire: { intensity: 0 }
  });
  stage.load(scene);
  const original = stage.cast.get('witch').root;
  stage.startAction(scene.ending, 10);
  stage.render(11.49, 'player');
  assert.equal(stage.blackout, false);
  assert.equal(stage.cast.get('witch').root, original);
  assert.equal(original.rotation.z, -Math.PI / 2);
  stage.render(11.5, 'player');
  assert.equal(stage.blackout, true);
  const replacement = stage.cast.get('witch').root;
  assert.notEqual(replacement, original);
  assert.equal(original.children.length, 0);
  assert.equal(replacement.userData.modelId, 'witch2');
  assert.equal(replacement.rotation.z, 0);
  assert.equal(replacement.position.y, 0);
  stage.render(12.499, 'player');
  assert.equal(stage.blackout, true);
  stage.render(12.5, 'player');
  assert.equal(stage.blackout, false);
  stage.render(20, 'player');
  assert.equal(stage.cast.get('witch').root, replacement);
  assert.equal(stage.castGroup.children.length, 2);
  assert.deepEqual(scene.characters.witch.model, 'witch');
  stage.load(scene);
  assert.equal(stage.blackout, false);
  assert.equal(stage.action, null);
  assert.notEqual(stage.cast.get('witch').root.userData.modelId, 'witch2');
  disposeGroup(stage.castGroup);
});
