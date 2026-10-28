import { PARRY, SHIELDS } from '../data/combat.js';
import { angleDelta, clamp, distance, facing, forward } from '../core/math.js';
import { attackFrame, attackRoot, attackAngle, attackSweep } from './attack-motion.js';
import { separateActors } from './actor-spacing.js';

const STEP = 1 / 120;
const LEAD = .9;

export function isFrontalAttack(target,attacker) {
  return Math.abs(angleDelta(target.angle,facing(target,attacker)))<1.23;
}

// Shared by the simulation and the cue: slashes contact later than thrusts.
export function attackTouches(attacker, target, time = attacker.time) {
  const d = attackFrame(attacker.data,time);
  if(d.projectile||d.parryStance||d.switchToMelee)return false;
  if (time < d.windup || time >= d.windup + d.active ||
      distance(attacker, target) > d.range + .25 || Math.abs(attacker.y - target.y) > .85) return false;
  const progress = clamp((time - d.windup) / d.active, 0, 1);
  const arc = d.motion === 'slash' ? attackSweep(d,time) : 0;
  return Math.abs(angleDelta(arc, angleDelta(attacker.angle, facing(attacker, target)))) < (d.motion === 'slash' ? .60 : d.motion==='shieldBash'?.65:.30);
}

function advanceGround(a,world) {
  const ground=world.ground(a.x,a.z);
  if(a.y>ground+.02||a.vy!==0){
    a.vy-=18*STEP;a.y+=a.vy*STEP;
    if(a.y<=ground){a.y=ground;a.vy=0;}
  }else a.y=ground;
  a.x=clamp(a.x,-11.5,11.5);a.z=clamp(a.z,-11.5,11.5);
}

// Parrying fixes the player's facing and movement. Forecast that same state,
// including per-tick separation: narrow thrusts can otherwise advertise contact
// that the bodies' push-out will prevent, or contact outside the shield's front.
function firstParryContact(world,enemy,receiver) {
  const d=enemy.data,p={...receiver},attacker={...enemy};
  for(let t=enemy.time+STEP;t<Math.min(d.duration,enemy.time+LEAD+STEP);t+=STEP){
    if(p.player)advanceGround(p,world);
    attacker.angle=attackAngle(attacker,p,t,STEP,world.enemyDrill,attacker.player?(world.lock?.id===receiver.id?p:world.lock):null);
    const dir=forward(attacker.angle);
    const offset=attackRoot(d,t)-attackRoot(d,t-STEP);
    attacker.x+=dir.x*offset;attacker.z+=dir.z*offset;
    const contact=attackFrame(d,t);
    if(!contact.hit.has(p.id)&&attackTouches(attacker,p,t)){
      // A non-frontal first hit resolves before any later parry opportunity.
      return !contact.unparryable&&isFrontalAttack(p,attacker)?t:null;
    }
    advanceGround(attacker,world);
    if(!p.player)advanceGround(p,world);
    separateActors(p,attacker);
  }
  return null;
}

// Predict first contact using the same root motion and body separation as combat.
// Nothing here advances the world or changes a combat/input decision.
export function parryCueFor(world,p,enemies) {
  if (world.finished || p.hp <= 0 || p.twoHand || !p.hasShield || SHIELDS[p.shield].noParry ||
      world.invulnerable(p) || p.stamina <= 0) return null;
  let imminent = null;
  for (const enemy of enemies) {
    const d = enemy.data;
    if (enemy.hp <= 0 || enemy.state !== 'attack' || d.unparryable ||
        !isFrontalAttack(p,enemy) || !world.lineOfSight(p, enemy)) continue;
    const t=firstParryContact(world,enemy,p);
    if(t!==null){
      const remaining = t - enemy.time;
      // Input is applied before this tick's actor updates. The end is exclusive.
      const elapsedAtContact=t-(p.player?0:STEP);
      const opens = Math.max(0, elapsedAtContact - PARRY.end + STEP);
      const closes = Math.max(0, elapsedAtContact - PARRY.start);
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
    }
  }
  return imminent;
}

export function incomingParryCue(world){return parryCueFor(world,world.player,world.enemies);}
