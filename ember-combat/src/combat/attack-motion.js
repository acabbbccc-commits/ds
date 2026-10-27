import { smooth } from '../core/math.js';

// One timeline supplies root motion, contact tests, animation, and parry prediction.
export function attackFrame(data,time) {
  return data.windows?.findLast(w=>time>=(w.poseStart||0)) || data.windows?.[0] || data;
}
export function attackRoot(data,time) {
  const windows=data.windows||[data];
  return (data.approach||0)*smooth(time/data.windup)+windows.reduce((sum,w)=>sum+w.lunge*smooth((time-(w.windup-.09))/.25),0);
}
