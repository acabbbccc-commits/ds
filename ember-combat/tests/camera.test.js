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
  s.world.player.time = 0.9;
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

function criticalFrame(s, time, fps = 60) {
  s.world.player.time = time;
  s.rig.update(1 / fps, time, s.world, { camera: { x: 1, y: 1 } });
}

test('critical shot circles wide, crash zooms on contact within 85ms, then releases smoothly', () => {
  const s = setup(1.05);
  settle(s);
  const entry = s.camera.position.clone();
  s.world.player.state = 'critical';
  s.world.player.data = { target: s.enemy, kind: 'riposte' };
  criticalFrame(s, 0);
  assert.ok(s.camera.position.distanceTo(entry) < 1e-8);
  criticalFrame(s, 0.8);
  const windup = s.camera.position.clone();
  const wideRange = s.rig.distance;
  const wideFov = s.camera.fov;
  const wideSize = screen(s.camera, s.world.player, 0.6).y - screen(s.camera, s.world.player, 1.6).y;
  assert.ok(Math.abs(angleDelta(Math.PI, s.rig.yaw)) > 1, 'visible orbit before contact');
  assert.ok(wideFov >= 48, 'hold the wide lens before contact');
  criticalFrame(s, 0.82);
  assert.equal(s.rig.distance, wideRange, 'action time alone cannot trigger the zoom');
  s.world.player.id = 1;
  s.rig.event({ type: 'hit', critical: true, from: 1 }, s.world);
  for (let frame = 1; frame <= 5; frame++) criticalFrame(s, 0.82 + frame / 60);
  const impact = s.camera.position.clone();
  assert.ok(impact.y < entry.y - 1.5);
  assert.ok(s.rig.distance < wideRange - 1.65, 'rapid physical dolly');
  assert.ok(s.camera.fov < wideFov - 13.8, 'rapid lens zoom');
  const closeSize = screen(s.camera, s.world.player, 0.6).y - screen(s.camera, s.world.player, 1.6).y;
  assert.ok(closeSize > wideSize * 2, 'character scale more than doubles at contact');
  for (let frame = 6; frame <= 29; frame++) criticalFrame(s, 0.82 + frame / 60);
  assert.ok(s.camera.fov < 38, 'retain close framing after the hit');
  assert.ok(s.camera.position.distanceTo(s.rig.focus) < windup.distanceTo(s.rig.focus) - 1);
  for (let frame = 30; frame <= 59; frame++) criticalFrame(s, 0.82 + frame / 60);
  assert.ok(s.camera.position.x > impact.x + 0.25);
  criticalFrame(s, 2.24);
  const ending = s.camera.position.clone();
  s.world.player.state = 'idle';
  s.rig.update(1 / 60, 2.25, s.world);
  assert.ok(s.camera.position.distanceTo(ending) < 0.8);
  for (let frame = 0; frame < 21; frame++) s.rig.update(1 / 60, 2.25 + frame / 60, s.world);
  assert.equal(s.rig.criticalShot, null, 'return completes within 0.35 seconds');
  assert.ok(Math.abs(angleDelta(Math.PI, s.rig.yaw)) < 0.01);
  assert.ok(Math.abs(s.rig.pitch - 0.65) < 0.01);
  settle(s);
  assert.ok(Math.abs(s.camera.fov - 48) < 0.001);
  assert.equal(s.rig.criticalShot, null);
});

test('ripostes and backstabs frame the actual victim despite a different lock and camera input', () => {
  for (const kind of ['riposte', 'backstab']) {
    for (const aspect of [16 / 9, 9 / 16]) {
      const s = setup(1.05);
      s.camera.aspect = aspect;
      settle(s);
      s.world.lock = { x: 8, y: 2, z: 9 };
      s.world.player.state = 'critical';
      s.world.player.id = 1;
      s.world.player.data = { target: s.enemy, kind };
      criticalFrame(s, 0);
      for (const time of [0.4, 0.82, 0.84, 0.9, 1.4, 1.9, 2.24]) {
        if (time === 0.82) s.rig.event({ type: 'hit', critical: true, from: 1 }, s.world);
        criticalFrame(s, time);
        for (const actor of [s.world.player, s.enemy]) {
          const torso = screen(s.camera, actor, 1.1);
          assert.ok(torso.x > 0.05 && torso.x < 0.95, `${kind} ${aspect} ${time}: x ${torso.x}`);
          assert.ok(torso.y > 0.05 && torso.y < 0.95, `${kind} ${aspect} ${time}: y ${torso.y}`);
        }
        assert.ok(s.rig.focus.x < 0.01);
        assert.ok(s.camera.position.toArray().every(Number.isFinite));
      }
    }
  }
});

test('critical framing is tied to action time across frame rates and follows an approach with frozen action time', () => {
  const positions = [30, 60, 120].map(fps => {
    const s = setup(1.05);
    settle(s, 4, fps);
    s.world.player.state = 'critical';
    s.world.player.data = { target: s.enemy };
    for (let frame = 0; frame <= fps * 0.8; frame++) criticalFrame(s, frame / fps, fps);
    return s.camera.position.clone();
  });
  assert.ok(positions[0].distanceTo(positions[2]) < 0.001);
  const s = setup();
  s.world.player.state = 'critical';
  s.world.player.data = { target: s.enemy };
  criticalFrame(s, 0);
  const before = s.camera.position.clone();
  s.world.player.x += 3;
  criticalFrame(s, 0);
  assert.ok(Math.abs(s.camera.position.x - before.x - 3) < 1e-8);
});

test('critical impact kick responds only to the player hit and reset restores the lens', () => {
  const s = setup();
  s.world.player.id = 1;
  s.rig.event({ type: 'hit', critical: true, from: 2 }, s.world);
  assert.equal(s.rig.impactAge, 1);
  s.world.player.state = 'critical';
  s.world.player.data = { target: s.enemy };
  criticalFrame(s, 0);
  criticalFrame(s, 0.85);
  const before = s.camera.position.clone();
  s.rig.event({ type: 'hit', critical: true, from: 1 }, s.world);
  criticalFrame(s, 0.85);
  assert.ok(s.camera.position.distanceTo(before) > 0.01);
  for (let i = 0; i < 30; i++) criticalFrame(s, 0.85);
  const held = s.camera.position.clone();
  for (let i = 0; i < 30; i++) criticalFrame(s, 0.85);
  assert.ok(s.camera.position.distanceTo(held) < 0.001);
  assert.ok(s.camera.fov < 38);
  s.rig.reset(s.world);
  assert.equal(s.camera.fov, 48);
  assert.equal(s.rig.criticalShot, null);
  assert.equal(s.rig.impactAction, null);
});

test('impact zoom advances during hitstop and reaches the same framing at 30, 60 and 120 fps', () => {
  const shots = [30, 60, 120].map(fps => {
    const s = setup(1.05);
    settle(s, 4, fps);
    s.world.player.id = 1;
    s.world.player.state = 'critical';
    s.world.player.data = { target: s.enemy };
    criticalFrame(s, 0, fps);
    criticalFrame(s, 0.82, fps);
    s.rig.event({ type: 'hit', critical: true, from: 1 }, s.world);
    for (let frame = 0; frame < fps / 10; frame++) criticalFrame(s, 0.82, fps);
    assert.ok(s.camera.fov <= 35.01);
    assert.ok(s.rig.distance < 3.04);
    return s.camera;
  });
  assert.ok(shots[0].position.distanceTo(shots[2].position) < 0.001);
  assert.ok(Math.abs(shots[0].fov - shots[2].fov) < 0.001);
});
