import { smooth, clamp, angleDelta, facing } from '../core/math.js';
import { KNIGHT_ENEMIES } from '../data/knights.js';

// Forecast and simulation must turn before applying the same tick's root motion.
export function attackAngle(attacker,target,time,dt,drill,lock){
  if(attacker.player&&lock&&time<attacker.data.windup*.65)return attacker.angle+clamp(angleDelta(attacker.angle,facing(attacker,lock)),-dt*1.7,dt*1.7);
  return KNIGHT_ENEMIES[attacker.type]&&!drill&&time<Math.min(.24,attacker.data.windup*.4)
    ?attacker.angle+clamp(angleDelta(attacker.angle,facing(attacker,target)),-dt*.8,dt*.8):attacker.angle;
}

// One timeline supplies root motion, contact tests, animation, and parry prediction.
export function attackFrame(data,time) {
  return data.windows?.findLast(w=>time>=(w.poseStart||0)) || data.windows?.[0] || data;
}
// The visible blade and the contact forecast use the identical horizontal sweep.
// Keep legacy actors' trajectories unchanged.
export function attackSweep(data,time){
  const progress=clamp((time-data.windup)/data.active,0,1);
  return (data.combo===0?1:-1)*((data.trajectory?.start??1.15)-(data.trajectory?.interpolation==='smooth'?smooth(progress):progress)*(data.spin?Math.PI*2:data.trajectory?.travel??2.3));
}
export function attackRoot(data,time) {
  const windows=data.windows||[data];
  return (data.approach||0)*smooth(time/data.windup)+windows.reduce((sum,w)=>{
    const rate=w.playbackRate||1;
    return sum+w.lunge*smooth((time-(w.windup-.09/rate))/(.25/rate));
  },0);
}
