import { Group, Mesh, MeshBasicMaterial, OctahedronGeometry, RingGeometry } from 'three';
import { clamp } from '../core/math.js';

const ALLY_COLOR = 0x6deccc;
const ENEMY_COLOR = 0xe992cd;

function ring(inner, outer, segments, color) {
  const mesh = new Mesh(new RingGeometry(inner, outer, segments), new MeshBasicMaterial({
    color, transparent: true, depthWrite: false, toneMapped: false
  }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 2;
  return mesh;
}

function dispose(object) {
  object.removeFromParent();
  object.traverse(child => {
    child.geometry?.dispose();
    child.material?.dispose();
  });
}

function makePortal(color) {
  const root = new Group();
  const border = ring(0.81, 0.96, 48, color);
  const sigil = ring(0.59, 0.68, 6, color);
  sigil.position.y = 0.015;
  root.add(border, sigil);
  return root;
}

function updatePortal(portal, position, progress, clock) {
  const power = clamp(progress, 0, 1);
  portal.position.set(position.x, position.y + 0.045, position.z);
  portal.scale.setScalar(0.3 + 0.85 * power);
  portal.rotation.y = 1.7 * clock;
  const [border, sigil] = portal.children;
  border.material.opacity = 0.25 + 0.65 * power;
  sigil.material.opacity = 0.32 + 0.45 * power;
  sigil.rotation.z = 1.1 * clock;
}

export function createSummoningEffects(scene) {
  const root = new Group();
  root.name = 'summoning-effects';
  scene.add(root);
  const portals = new Map();
  const marks = new Map();
  let focus = null;

  function sync(map, active, color, create, update) {
    const ids = new Set();
    for (const actor of active) {
      ids.add(actor.id);
      let object = map.get(actor.id);
      if (!object) {
        object = create(color(actor));
        map.set(actor.id, object);
        root.add(object);
      }
      update(object, actor);
    }
    for (const [id, object] of map) {
      if (ids.has(id)) continue;
      dispose(object);
      map.delete(id);
    }
  }

  function clear() {
    for (const child of [...root.children]) dispose(child);
    marks.clear();
    portals.clear();
    focus = null;
  }

  return {
    update(world, boss) {
      const { player, clock } = world;
      const casters = [player, boss].filter(actor => actor?.data.npcAnimation && actor.data.position && actor.hp > 0);
      sync(portals, casters, actor => actor.player ? ALLY_COLOR : ENEMY_COLOR, makePortal, (portal, actor) => {
        const windup = actor.data.npcAnimation.windup;
        const progress = actor.time < windup ? actor.time / windup : 1 - (actor.time - windup) / (actor.duration - windup);
        updatePortal(portal, actor.data.position, progress, clock);
      });
      const spirits = world.enemies.filter(actor => actor.summonOwner && actor.hp > 0);
      sync(marks, spirits, actor => actor.summonOwner.player ? ALLY_COLOR : ENEMY_COLOR,
        color => ring(0.41, 0.49, 24, color), (mark, actor) => {
          const arrival = Math.max(0, 1 - (clock - actor.summonBornAt) / 0.38);
          mark.position.set(actor.x, actor.y + 0.04, actor.z);
          mark.scale.setScalar(1 + arrival * 0.55);
          mark.material.opacity = 0.58 + arrival * 0.38;
        });
      if (!player.summonerPlayer || player.hp <= 0 || world.finished) {
        if (focus) dispose(focus);
        focus = null;
        return;
      }
      if (!focus) {
        focus = new Mesh(new OctahedronGeometry(0.13), new MeshBasicMaterial({ color: ALLY_COLOR, toneMapped: false }));
        focus.name = 'summoner-focus';
        root.add(focus);
      }
      const angle = player.angle + Math.PI * 0.58;
      focus.position.set(player.x + Math.sin(angle) * 0.59, player.y + 1.72 + Math.sin(clock * 4) * 0.09,
        player.z + Math.cos(angle) * 0.59);
      focus.rotation.set(clock * 1.4, clock * 2.2, 0.25);
    },
    clear,
    dispose() {
      clear();
      root.removeFromParent();
    }
  };
}
