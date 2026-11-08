import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Effects } from '../src/render/effects.js';

function createEffects(context) {
  const scene = new THREE.Scene();
  const effects = new Effects(scene);
  context.after(() => {
    effects.clear();
    effects.particleGeometry.dispose();
  });
  return {
    scene,
    effects
  };
}
test('particles integrate gravity, fade and expire while retaining their shared geometry', context => {
  context.mock.method(Math, 'random', () => 0.5);
  const {scene, effects} = createEffects(context);
  effects.burst(0, 1, 0, 16777215, 2, 2, 0.1, 2, 8);
  let disposedMaterials = 0;
  let disposedGeometries = 0;
  effects.particleGeometry.addEventListener('dispose', () => {
    disposedGeometries++;
  });
  for (const particle of effects.particles) {
    assert.equal(particle.mesh.geometry, effects.particleGeometry);
    particle.mesh.material.addEventListener('dispose', () => {
      disposedMaterials++;
    });
  }
  effects.update(0.25);
  const particle = effects.particles[0];
  assert.ok(Math.abs(particle.mesh.position.y - 0.8) < 1e-9);
  assert.equal(particle.remainingLife, 1.25);
  assert.equal(particle.mesh.material.opacity, 0.625);
  assert.equal(particle.mesh.rotation.x, 3.75);
  effects.update(2);
  assert.equal(effects.particles.length, 0);
  assert.equal(scene.children.length, 0);
  assert.equal(disposedMaterials, 2);
  assert.equal(disposedGeometries, 0);
});
for (const [type, details, count, marks] of [
    [
      'hit',
      {},
      20,
      1
    ],
    [
      'hit',
      { critical: true },
      80,
      1
    ],
    [
      'bleed',
      {},
      20,
      1
    ],
    [
      'block',
      {},
      28,
      0
    ],
    [
      'block',
      { chip: 1 },
      33,
      0
    ],
    [
      'parry',
      {},
      47,
      0
    ],
    [
      'guardbreak',
      {},
      28,
      0
    ],
    [
      'roll',
      { weight: 'heavy' },
      22,
      0
    ],
    [
      'roll',
      { weight: 'light' },
      5,
      0
    ],
    [
      'heal',
      {},
      30,
      0
    ],
    [
      'curse',
      {},
      44,
      0
    ]
  ]) {
  test(`${ type } ${ JSON.stringify(details) } retains its particle and mark counts`, context => {
    const {effects} = createEffects(context);
    effects.event({
      type,
      x: 0,
      y: 0,
      z: 0,
      ...details
    });
    assert.equal(effects.particles.length, count);
    assert.equal(effects.bloodMarks.length, marks);
    assert.ok(effects.particles.every(particle => particle.mesh.position.toArray().every(Number.isFinite)));
  });
}
test('blood marks are bounded and their removed geometry and material are released', context => {
  const {effects, scene} = createEffects(context);
  effects.event({
    type: 'hit',
    x: 0,
    y: 0,
    z: 0
  });
  const oldestMark = effects.bloodMarks[0];
  let geometryDisposals = 0;
  let materialDisposals = 0;
  oldestMark.geometry.addEventListener('dispose', () => {
    geometryDisposals++;
  });
  oldestMark.material.addEventListener('dispose', () => {
    materialDisposals++;
  });
  for (let index = 0; index < 35; index++) {
    effects.event({
      type: 'hit',
      x: index,
      y: 0,
      z: 0
    });
  }
  assert.equal(effects.bloodMarks.length, 35);
  assert.equal(scene.children.includes(oldestMark), false);
  assert.equal(geometryDisposals, 1);
  assert.equal(materialDisposals, 1);
});
test('clearing effects repeatedly removes all live resources without releasing them twice', context => {
  const {effects, scene} = createEffects(context);
  effects.event({
    type: 'hit',
    x: 0,
    y: 0,
    z: 0
  });
  let materialDisposals = 0;
  for (const particle of effects.particles) {
    particle.mesh.material.addEventListener('dispose', () => {
      materialDisposals++;
    });
  }
  effects.bloodMarks[0].material.addEventListener('dispose', () => {
    materialDisposals++;
  });
  effects.clear();
  effects.clear();
  assert.equal(effects.particles.length, 0);
  assert.equal(effects.bloodMarks.length, 0);
  assert.equal(scene.children.length, 0);
  assert.equal(materialDisposals, 21);
});

test('critical impact throws directional blood and short gold streaks with a fading light', context => {
  context.mock.method(Math, 'random', () => 0.5);
  const { effects, scene } = createEffects(context);
  effects.event({ type: 'hit', critical: true, impactAngle: Math.PI / 2, x: 1, y: 0, z: 2 });
  assert.ok(effects.particles.slice(0, 44).every(particle => particle.velocity.x > 2));
  const sparks = effects.particles.filter(particle => particle.streak);
  assert.equal(sparks.length, 24);
  assert.ok(sparks.every(particle => particle.mesh.material.blending === THREE.AdditiveBlending));
  assert.equal(scene.children.includes(effects.criticalLight), true);
  effects.update(0.07);
  assert.ok(effects.criticalLight.intensity > 0 && effects.criticalLight.intensity < 2);
  effects.update(0.1);
  assert.equal(scene.children.includes(effects.criticalLight), false);
  effects.update(1);
  assert.equal(effects.particles.length, 0);
  effects.clear();
  assert.equal(scene.children.length, 0);
});
