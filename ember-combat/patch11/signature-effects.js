import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry } from 'three';
import { clamp } from '../src/core/math.js';
import { installMethodLayer } from '../src/core/method-layers.js';

const HEIGHT_ABOVE_GROUND = .035;

function floorMesh(group, geometry, color, x = 0, z = 0) {
  const material = new MeshBasicMaterial({ color, transparent: true, depthWrite: false, toneMapped: false });
  const mesh = new Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0, z);
  group.add(mesh);
  return mesh;
}

function clear(group) {
  for (const mesh of group.children) {
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
  group.clear();
}

function buildIndicator(group, boss, sequence, world) {
  const color = boss.npcProfile.palette.trim;
  const { zone, origin, step } = sequence;
  if (zone) {
    group.rotation.y = 0;
    group.position.set(zone.x, world.ground(zone.x, zone.z) + HEIGHT_ABOVE_GROUND, zone.z);
    floorMesh(group, new RingGeometry(zone.innerRadius, zone.radius, 48), color);
    floorMesh(group, new RingGeometry(zone.radius - .047, zone.radius, 48), color);
    if (zone.innerRadius) floorMesh(group, new RingGeometry(zone.innerRadius, zone.innerRadius + .042, 48), color);
    return;
  }
  if (step.telegraph === 'lane') {
    const from = Math.min(0, step.approach ?? 0);
    const to = step.reach + .25 + Math.max(0, (step.approach ?? 0) + (step.advance ?? 0));
    const span = to - from;
    const center = (to + from) / 2;
    group.rotation.y = origin.angle;
    group.position.set(origin.x, world.ground(origin.x, origin.z) + HEIGHT_ABOVE_GROUND, origin.z);
    floorMesh(group, new PlaneGeometry(.63, span), color, 0, center);
    floorMesh(group, new PlaneGeometry(.027, span), color, -.31, center);
    floorMesh(group, new PlaneGeometry(.027, span), color, .31, center);
    return;
  }
  group.rotation.y = 0;
  floorMesh(group, new RingGeometry(.38, .445, 40), color);
}

export function installSignatureEffects(world, scene) {
  if (!scene?.scene) return () => {};
  const group = new Group();
  group.name = 'patch11-signature-telegraph';
  group.visible = false;
  scene.scene.add(group);
  let currentAction;
  const removeUpdate = installMethodLayer(scene, 'update', next => function (...args) {
    const boss = world.patch11Boss;
    const sequence = boss?.patch11Signature;
    if (sequence && !world.finished && boss.state === 'attack' && boss.data === sequence.action) {
      const { action, zone, step } = sequence;
      if (currentAction !== action) {
        clear(group);
        buildIndicator(group, boss, sequence, world);
        currentAction = action;
      }
      const impact = zone?.impactAt ?? action.windup;
      const time = boss.time - impact;
      const fixed = Boolean(zone || step.telegraph);
      if (!fixed) group.position.set(boss.x, boss.y + HEIGHT_ABOVE_GROUND, boss.z);
      const windup = clamp(boss.time / impact, 0, 1);
      const fade = clamp(1 - time / (fixed ? .26 : .16), 0, 1);
      group.visible = fade > 0;
      for (const [index, mesh] of group.children.entries()) {
        const outline = index > 0 || !fixed;
        mesh.material.opacity = time < 0
          ? (outline ? .39 + .45 * windup : .06 + .14 * windup)
          : (outline ? .91 : .57) * fade;
      }
    } else if (currentAction) {
      clear(group);
      currentAction = undefined;
      group.visible = false;
    }
    return next.apply(this, args);
  });
  return () => {
    removeUpdate();
    clear(group);
    group.removeFromParent();
  };
}
