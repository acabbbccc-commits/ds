import { DynamicDrawUsage, InstancedMesh, Matrix4, MeshBasicMaterial, RingGeometry } from 'three';
import { TEAM_SIZE } from './battle.js';

export function createTeamMarkers(scene) {
  const geometry = new RingGeometry(0.43, 0.55, 24).rotateX(-Math.PI / 2);
  const matrix = new Matrix4();
  const teams = new Map([['red', 0xff785f], ['blue', 0x61baff]].map(([faction, color]) => {
    const material = new MeshBasicMaterial({ color, toneMapped: false });
    const markers = new InstancedMesh(geometry, material, TEAM_SIZE);
    markers.name = `npc-team-${faction}-markers`;
    markers.count = 0;
    markers.frustumCulled = false;
    markers.instanceMatrix.setUsage(DynamicDrawUsage);
    scene.add(markers);
    return [faction, markers];
  }));
  return {
    update(battle) {
      for (const markers of teams.values()) markers.count = 0;
      if (!battle) return;
      for (const npc of battle.combatants) {
        if (npc.hp <= 0) continue;
        const markers = teams.get(npc.faction);
        matrix.makeTranslation(npc.x, battle.world.ground(npc.x, npc.z) + 0.045, npc.z);
        markers.setMatrixAt(markers.count++, matrix);
      }
      for (const markers of teams.values()) markers.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const markers of teams.values()) {
        markers.removeFromParent();
        markers.dispose();
        markers.material.dispose();
      }
      geometry.dispose();
    }
  };
}
