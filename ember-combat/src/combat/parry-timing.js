import { PARRY, SHIELDS } from '../data/combat.js';
import { angleDelta, clamp, distance, facing, forward } from '../core/math.js';
import { attackFrame, attackRoot } from './attack-motion.js';

const STEP = 1 / 120;
const LEAD = .9;

// Shared by the simulation and the cue: slashes contact later than thrusts.
export function attackTouches(attacker, target, time = attacker.time) {
  const d = attackFrame(attacker.data,time);
  if (time < d.windup || time >= d.windup + d.active ||
      distance(attacker, target) > d.range + .25 || Math.abs(attacker.y - target.y) > .85) return false;
  const progress = clamp((time - d.windup) / d.active, 0, 1);
  const arc = d.motion === 'slash' ? (d.combo === 0 ? 1 : -1) * (1.15 - progress * 2.3) : 0;
  return Math.abs(angleDelta(arc, angleDelta(attacker.angle, facing(attacker, target)))) < (d.motion === 'slash' ? .60 : d.motion==='shieldBash'?.65:.30);
}

// Predict first contact at the current player position, including the attack lunge.
// Nothing here advances the world or changes a combat/input decision.
export function incomingParryCue(world) {
  const p = world.player;
  if (world.finished || p.hp <= 0 || p.twoHand || SHIELDS[p.shield].noParry ||
      world.invulnerable(p) || p.stamina <= 0) return null;
  let imminent = null;
  for (const enemy of world.enemies) {
    const d = enemy.data;
    if (enemy.hp <= 0 || enemy.state !== 'attack' || d.unparryable ||
        Math.abs(angleDelta(p.angle, facing(p, enemy))) >= 1.23 || !world.lineOfSight(p, enemy)) continue;
    const root = attackRoot(d,enemy.time);
    const dir = forward(enemy.angle);
    const projected = { x: enemy.x, y: enemy.y, z: enemy.z, angle: enemy.angle, data: d };
    for (let t = enemy.time + STEP; t < Math.min(d.duration,enemy.time+LEAD+STEP); t += STEP) {
      const contact=attackFrame(d,t);
      if(contact.hit.has(p.id))continue;
      const offset = attackRoot(d,t) - root;
      projected.x = clamp(enemy.x + dir.x * offset, -11.5, 11.5);
      projected.z = clamp(enemy.z + dir.z * offset, -11.5, 11.5);
      if (!attackTouches(projected, p, t)) continue;
      const remaining = t - enemy.time;
      if (remaining > LEAD) break;
      // Input is applied before this tick's actor updates. The end is exclusive.
      const opens = Math.max(0, t - PARRY.end + STEP);
      const closes = Math.max(0, t - PARRY.start);
      const start = Math.max(0, t - LEAD);
      const duration = t - start;
      const cue = {
        id: enemy.id, impact: t, remaining,
        progress: clamp((enemy.time - start) / duration, 0, 1),
        orangeStart: (opens - start) / duration,
        orangeEnd: (closes - start) / duration,
        phase: enemy.time < opens - 1e-8 ? 'wait' : enemy.time <= closes + 1e-8 ? 'ready' : 'danger',
        canInput: world.available(p),
      };
      if (!imminent || cue.remaining < imminent.remaining) imminent = cue;
      break;
    }
  }
  return imminent;
}
