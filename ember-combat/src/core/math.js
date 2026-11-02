export const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));
export const lerp = (start, end, progress) => start + (end - start) * progress;

export function smooth(progress) {
  const clampedProgress = clamp(progress, 0, 1);
  return clampedProgress * clampedProgress * (3 - 2 * clampedProgress);
}
export const angleDelta = (fromAngle, toAngle) => Math.atan2(Math.sin(toAngle - fromAngle), Math.cos(toAngle - fromAngle));
export const facing = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
export const distance = (first, second) => Math.hypot(first.x - second.x, first.z - second.z);
export const forward = angle => ({
  x: Math.sin(angle),
  z: Math.cos(angle)
});

export function segmentDistance(point, start, end) {
  const segmentX = end.x - start.x;
  const segmentZ = end.z - start.z;
  const lengthSquared = segmentX * segmentX + segmentZ * segmentZ;
  const projection = ((point.x - start.x) * segmentX + (point.z - start.z) * segmentZ) / (lengthSquared || 1);
  const progress = clamp(projection, 0, 1);
  return Math.hypot(point.x - start.x - segmentX * progress, point.z - start.z - segmentZ * progress);
}
