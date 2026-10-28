import { distance } from '../core/math.js';

// Shared by the live simulation and the incoming-contact forecast.
export function separateActors(a,b) {
  const d=distance(a,b);
  if(d>=.7||d<=.001||Math.abs(a.y-b.y)>=.6)return;
  const push=(.7-d)*.5,x=(a.x-b.x)/d,z=(a.z-b.z)/d;
  a.x+=x*push;a.z+=z*push;b.x-=x*push;b.z-=z*push;
}
