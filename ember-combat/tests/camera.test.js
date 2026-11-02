import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CombatCamera } from '../src/render/camera.js';
import { angleDelta } from '../src/core/math.js';

function setup(gap = 1.35) {
  const player = {
    x: 0,
    y: 0,
    z: 2,
    state: 'idle'
  };
  const enemy = {
    x: 0,
    y: 0,
    z: 2 - gap
  };
  const world = {
    player,
    lock: enemy,
    ground: () => 0
  };
  const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 90);
  const rig = new CombatCamera(camera);
  rig.reset(world);
  return {
    world,
    enemy,
    camera,
    rig
  };
}

function settle(s, seconds = 4, fps = 60) {
  for (let i = 0; i < seconds * fps; i++) {
    s.rig.update(1 / fps, i / fps, s.world);
  }
}

function screen(camera, actor, height) {
  const point = new THREE.Vector3(actor.x, actor.y + height, actor.z).project(camera);
  return {
    x: (point.x + 1) / 2,
    y: (1 - point.y) / 2
  };
}
test('close lock-on frames the player low and large with the enemy visible above', () => {
  for (const gap of [0.8, 1.35, 2.2]) {
    const s = setup(gap);
    settle(s);
    const head = screen(s.camera, s.world.player, 1.9);
    const feet = screen(s.camera, s.world.player, 0);
    const targetHead = screen(s.camera, s.enemy, 1.9);
    assert.ok(feet.y > 0.8 && feet.y < 1, `gap ${ gap }: feet ${ feet.y }`);
    assert.ok(feet.y - head.y > 0.33, `gap ${ gap }: player size ${ feet.y - head.y }`);
    assert.ok(targetHead.y > 0.1 && targetHead.y < head.y - 0.07, `gap ${ gap }: heads ${ targetHead.y }, ${ head.y }`);
  }
});
test('approaching a target brings the camera closer and raises its viewing angle', () => {
  const s = setup(5);
  settle(s);
  const farDistance = s.rig.distance;
  const farPitch = s.rig.pitch;
  s.enemy.z = 0.65;
  let last = s.camera.position.clone();
  for (let i = 0; i < 240; i++) {
    s.rig.update(1 / 60, i / 60, s.world);
    assert.ok(s.camera.position.distanceTo(last) < 0.12, 'no position jump on approach');
    last.copy(s.camera.position);
  }
  assert.ok(s.rig.distance < farDistance - 1.4);
  assert.ok(s.rig.pitch > farPitch + 0.2);
});
test('near-contact and yaw wrap do not flip the camera', () => {
  const s = setup(0.05);
  for (let i = 0; i < 60; i++) {
    s.enemy.x = Math.sin(i) * 0.04;
    s.enemy.z = 2 + Math.cos(i) * 0.04;
    s.rig.update(1 / 60, i / 60, s.world);
    assert.equal(s.rig.yaw, Math.PI);
  }
  s.enemy.x = -0.1;
  s.enemy.z = 0;
  s.rig.yaw = Math.PI - 0.01;
  s.rig.update(1 / 60, 1, s.world);
  assert.ok(Math.abs(angleDelta(Math.PI, s.rig.yaw)) < 0.02);
});
test('target changes and lock release blend the focus instead of snapping', () => {
  const s = setup(2);
  settle(s);
  const before = s.rig.focus.clone();
  s.world.lock = {
    x: 2,
    y: 0,
    z: 1
  };
  s.rig.update(1 / 60, 4, s.world);
  assert.ok(s.rig.focus.distanceTo(before) < 0.2);
  const locked = s.rig.focus.clone();
  s.world.lock = null;
  s.rig.update(1 / 60, 4.02, s.world);
  assert.ok(s.rig.focus.distanceTo(locked) < 0.2);
  settle(s);
  assert.ok(s.rig.focus.distanceTo(new THREE.Vector3(0, 1.15, 2)) < 0.001);
});
test('lock-on framing converges at 30, 60 and 120 fps', () => {
  const positions = [30, 60, 120].map(fps => {
    const s = setup();
    settle(s, 4, fps);
    return s.camera.position;
  });
  assert.ok(positions[0].distanceTo(positions[2]) < 0.001);
  assert.ok(positions[1].distanceTo(positions[2]) < 0.001);
});
test('critical camera follows the victim without requiring lock-on', () => {
  const s = setup(1);
  s.world.lock = null;
  s.world.player.state = 'critical';
  s.world.player.data = { target: s.enemy };
  settle(s);
  assert.ok(s.rig.focus.z < s.world.player.z - 0.4);
  assert.ok(s.camera.position.toArray().every(Number.isFinite));
});
test('camera stays above raised ground while following an elevated target', () => {
  const s = setup(2);
  s.enemy.y = 2.4;
  s.world.ground = () => 2.4;
  settle(s);
  assert.ok(s.camera.position.y >= 3.05);
  assert.ok(s.rig.focus.y > 2);
});
