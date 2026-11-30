import { Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import { PATCH8_MARKS } from '../data/patch8-marks.js';

const QUARTER = Math.PI / 2;
const GAP = 0.11;
const FLASH_SECONDS = 0.48;

export function createPatch8MarkEffects(scene) {
  if (!scene) return null;
  const indicators = new Map();
  const geometries = Object.fromEntries(Object.keys(PATCH8_MARKS).map((id, index) => [
    id, new RingGeometry(0.51, 0.68, 14, 1, index * QUARTER + GAP, QUARTER - GAP * 2).rotateX(-QUARTER)
  ]));

  function remove(enemy, { root, arcs }) {
    root.removeFromParent();
    for (const arc of arcs.values()) arc.material.dispose();
    indicators.delete(enemy);
  }

  function clear() {
    for (const [enemy, indicator] of indicators) remove(enemy, indicator);
  }

  return {
    update(marks, time, visible) {
      for (const [enemy, indicator] of indicators) {
        if (marks.has(enemy)) indicator.root.visible = visible;
        else remove(enemy, indicator);
      }
      if (!visible) return;
      for (const [enemy, entries] of marks) {
        let indicator = indicators.get(enemy);
        if (!indicator) {
          const root = new Group();
          root.name = 'patch8-mark-indicator';
          scene.add(root);
          indicator = { root, arcs: new Map() };
          indicators.set(enemy, indicator);
        }
        const { root, arcs } = indicator;
        root.position.set(enemy.x, enemy.y + 0.075, enemy.z);
        for (const [id, arc] of arcs) arc.visible = entries.has(id);
        for (const [id, entry] of entries) {
          let arc = arcs.get(id);
          if (!arc) {
            arc = new Mesh(geometries[id], new MeshBasicMaterial({
              color: PATCH8_MARKS[id].color, transparent: true, depthWrite: false, toneMapped: false
            }));
            arc.name = id;
            root.add(arc);
            arcs.set(id, arc);
          }
          const flash = Math.max(0, 1 - (time - entry.appliedAt) / FLASH_SECONDS);
          arc.material.opacity = 0.8 + 0.2 * flash;
          arc.scale.setScalar(1 + 0.25 * flash);
        }
      }
    },
    clear,
    dispose() {
      clear();
      for (const geometry of Object.values(geometries)) geometry.dispose();
    }
  };
}
