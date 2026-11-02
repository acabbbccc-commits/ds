import { clamp } from '../core/math.js';
export const ARENA_HALF_EXTENT = 11.5;
const GRAVITY = 18;
const GROUND_SNAP_DISTANCE = 0.02;

export function advanceGroundedActor(combatant, world, deltaTime) {
  const groundHeight = world.ground(combatant.x, combatant.z);
  let landed = false;
  if (combatant.y > groundHeight + GROUND_SNAP_DISTANCE || combatant.vy !== 0) {
    combatant.vy -= GRAVITY * deltaTime;
    combatant.y += combatant.vy * deltaTime;
    if (combatant.y <= groundHeight) {
      combatant.y = groundHeight;
      combatant.vy = 0;
      landed = true;
    }
  } else {
    combatant.y = groundHeight;
  }
  combatant.x = clamp(combatant.x, -ARENA_HALF_EXTENT, ARENA_HALF_EXTENT);
  combatant.z = clamp(combatant.z, -ARENA_HALF_EXTENT, ARENA_HALF_EXTENT);
  return landed;
}
