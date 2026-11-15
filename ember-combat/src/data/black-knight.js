import { legacyExecution } from './legacy-execution.js';
import { damage } from './combat.js';
const REFERENCE_PLAYER_DEFENSE = 118;

function attackPower(hp) {
  let low = 0;
  let high = 2000;
  for (let i = 0; i < 32; i++) {
    const mid = (low + high) / 2;
    if (damage(mid, REFERENCE_PLAYER_DEFENSE) < hp) {
      low = mid;
    } else {
      high = mid;
    }
  }
  return (low + high) / 2;
}
const move = (label, referenceDamage, motion, windup, active, recovery, range, lunge, staminaDamage, extra = {}) => ({
  label,
  referenceDamage,
  motion,
  windup,
  active,
  recovery,
  range,
  lunge,
  staminaDamage,
  duration: windup + active + recovery,
  ar: attackPower(referenceDamage),
  poise: 65,
  cost: 0,
  kind: 'blackKnight',
  combo: 0,
  unparryable: false,
  unguardable: false,
  damageType: 'normal',
  ...extra
});
export const BLACK_KNIGHT_ATTACKS = {
  combo: move('4連横斬りコンボ', 420, 'slash', 0.8, 0.28, 0.45, 2.85, 0.35, 95, {
    sequence: [
      {
        start: 0,
        windup: 0.8,
        active: 0.28,
        recovery: 0.4,
        motion: 'slash',
        combo: 0,
        lunge: 0.35
      },
      {
        start: 1.48,
        windup: 0.48,
        active: 0.28,
        recovery: 0.32,
        motion: 'slash',
        combo: 1,
        lunge: 0.32
      },
      {
        start: 2.56,
        windup: 0.48,
        active: 0.28,
        recovery: 0.32,
        motion: 'slash',
        combo: 0,
        lunge: 0.35
      },
      {
        start: 3.64,
        windup: 0.64,
        active: 0.25,
        recovery: 1,
        motion: 'thrust',
        combo: 1,
        lunge: 0.7,
        damageType: 'thrust'
      }
    ],
    duration: 5.53
  }),
  pound: move('地面叩きつけ', 450, 'overhead', 0.88, 0.26, 1.12, 2.85, 0.52, 135, { knockback: 0.75 }),
  golf: move('ゴルフスイング', 450, 'underhand', 1.02, 0.34, 1.18, 2.8, 0.6, 120, {
    knockup: 5.2,
    knockback: 0.45
  }),
  stab: move('前方向の突き', 413, 'thrust', 0.66, 0.23, 0.78, 3.1, 0.65, 90, { damageType: 'thrust' }),
  charged: move('チャージ突き', 420, 'thrust', 1.42, 0.26, 1.12, 3.45, 1, 120, {
    damageType: 'thrust',
    charged: true,
    knockback: 0.85
  }),
  running: move('ランニングチャージ突き', 420, 'thrust', 1.18, 0.28, 1.02, 3.45, 1.25, 130, {
    damageType: 'thrust',
    charged: true,
    approach: 2.8,
    knockback: 1
  }),
  bash: move('盾バッシュ', 210, 'shieldBash', 0.56, 0.22, 0.84, 1.15, 0.55, 110, {
    damageType: 'strike',
    knockback: 0.95,
    poise: 90
  })
};

export function blackKnightAttack(id) {
  const source = BLACK_KNIGHT_ATTACKS[id];
  if (!source) {
    throw new RangeError(`Unknown black knight attack: ${ id }`);
  }
  return legacyExecution(source, 'blackKnight', id, 1.24);
}
