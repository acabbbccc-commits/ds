import {
  ENEMY_LOADOUTS,
  SHARED_MOVE_NAMES
} from './weapons.js';

export function legacyExecution(source, type, id, scale) {
  const profile = type === 'balderCrossbow' ? 'balderSword' : type === 'silverGreatbow' ? 'silverSword' : type;
  const family = type === 'blackKnight' ? 'blackKnight' : type.startsWith('heavy') ? 'heavy' : type.startsWith('silver') ? 'silver' : 'balder';
  const moveId = `${ SHARED_MOVE_NAMES[profile]?.includes(id) ? profile : type }.${ id }`;
  const data = {
    ...source,
    attackId: id,
    id: moveId,
    moveId,
    weaponId: ENEMY_LOADOUTS[type].weapon,
    profile,
    family,
    range: Number((source.range / scale).toFixed(4)),
    motionId: `${ family }.${ source.motion }`,
    trajectory: type === 'blackKnight' ? {
      interpolation: 'smooth',
      start: 1.4,
      travel: 2.85
    } : {
      interpolation: 'smooth',
      start: 1.15,
      travel: 2.3
    },
    hit: new Set(),
    swung: false
  };
  if (source.sequence) {
    data.windows = source.sequence.map((s, i) => ({
      ...data,
      ...s,
      range: Number(((s.range ?? source.range) / scale).toFixed(4)),
      ar: s.ar ?? source.powers?.[i] ?? source.ar,
      motionId: `${ family }.${ s.motion }`,
      poseStart: s.start,
      windup: s.start + s.windup,
      hit: new Set(),
      swung: false
    }));
  }
  return data;
}
