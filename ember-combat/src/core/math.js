export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
export const angleDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export const facing = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const forward = angle => ({ x: Math.sin(angle), z: Math.cos(angle) });
export function segmentDistance(p, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
}
