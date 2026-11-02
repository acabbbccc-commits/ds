import { distance } from '../core/math.js';

export function separateActors(firstActor, secondActor) {
  const separationDistance = distance(firstActor, secondActor);
  if (separationDistance >= 0.7 || separationDistance <= 0.001 || Math.abs(firstActor.y - secondActor.y) >= 0.6) {
    return;
  }
  const pushDistance = (0.7 - separationDistance) * 0.5;
  const x = (firstActor.x - secondActor.x) / separationDistance;
  const z = (firstActor.z - secondActor.z) / separationDistance;
  firstActor.x += x * pushDistance;
  firstActor.z += z * pushDistance;
  secondActor.x -= x * pushDistance;
  secondActor.z -= z * pushDistance;
}
