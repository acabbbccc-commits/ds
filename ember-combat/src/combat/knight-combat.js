import { KNIGHT_ENEMIES, KNIGHT_ATTACKS, knightAttack } from '../data/knights.js';
import { clamp, angleDelta, distance, facing, forward, segmentDistance } from '../core/math.js';

export function startKnightAttack(world,a,id){
  if(!KNIGHT_ENEMIES[a.type]||!world.available(a))return false;
  const data=knightAttack(a.type,id);
  if(!data.switchToMelee){a.ranged=!!data.projectile;a.hasShield=!a.ranged&&(KNIGHT_ENEMIES[a.type].shield||a.type==='silverGreatbow');}
  a.twoHand=!!data.twoHanded;
  world.setState(a,'attack',data.duration,data);a.speed=0;
  world.emit('attackStart',a,{kind:id,motion:data.motion,label:data.label});return true;
}
export function knightAI(world,a,dt){
  const spec=KNIGHT_ENEMIES[a.type],drill=world.enemyDrill;
  if(drill?.mode==='repeat'){
    a.speed=0;if(!world.available(a))return;
    if(!KNIGHT_ATTACKS[a.type][drill.attack]){a.guard=drill.attack==='@guard';a.state=a.guard?'guard':'idle';return;}
    a.brain-=dt;if(a.brain<=0){
      // A repeat resets the demonstrator only; the player retains full combat controls.
      a.x=0;a.z=0;a.y=world.ground(0,0);a.angle=0;
      startKnightAttack(world,a,drill.attack);a.brain=1.0;
    }return;
  }
  if(!world.available(a)||world.player.hp<=0)return;
  const d=distance(a,world.player),turn=angleDelta(a.angle,facing(a,world.player));
  a.angle+=clamp(turn,-dt*(spec.family==='heavy'?1.3:2.5),dt*(spec.family==='heavy'?1.3:2.5));
  a.brain-=dt;a.speed=0;a.guard=false;if(d>23)return;
  if(a.ranged){
    if(d<3.7){startKnightAttack(world,a,'switchMelee');a.brain=.5;return;}
    if(a.brain<=0&&Math.abs(turn)<.18){startKnightAttack(world,a,a.type==='silverGreatbow'?'greatShot':'shot');a.brain=1.2;return;}
  }else{
    if(a.brain<=0&&Math.abs(turn)<.45){
      let pool;
      if(spec.family==='heavy')pool=d>3.8&&d<7?['charge']:d<3.3?['swing','doubleSwing','slam','bash']:[];
      else if(a.type==='balderRapier')pool=d<2.8?['quickThrust','doubleThrust','parryStance']:[];
      else if(a.type==='silverSpear')pool=d>4&&d<8?['lunge']:d<4?['triplePoke','spin','spinThrust','slowSpin','shieldPierce',...(d<1.8?['bash']:[])]:[];
      else if(spec.family==='silver')pool=d>3.7&&d<8?['runningSlash']:d<3?['thrust','rightSlash','tripleSlash','bashThrust','shieldPierce',...(d<1.7?['bash']:[])]:[];
      else pool=d<2.8?['thrust','doubleThrust','heavySlash','doubleSlash','tripleSlash',...(d<1.65?['bash']:[])]:[];
      if(pool.length){const id=pool[(a.attackCycle||0)%pool.length];a.attackCycle=(a.attackCycle||0)+1;startKnightAttack(world,a,id);a.brain=.75;return;}
    }
    const hold=a.type==='silverSpear'?2.7:spec.family==='heavy'?2.0:1.65;
    if(d>hold){const f=forward(a.angle);a.speed=spec.family==='heavy'?.85:d>6?2.0:1.25;a.x+=f.x*a.speed*dt;a.z+=f.z*a.speed*dt;}
    a.guard=a.hasShield&&a.stamina>20&&d<4&&Math.sin(world.clock*.9+a.id)>.2;
  }
  a.state=a.guard?'guard':'idle';
}
export function launchProjectile(world,a,data){
  const f=forward(a.angle),height=data.projectile==='greatArrow'?1.55:1.22;
  const projectile={id:world.nextProjectileId++,owner:a,kind:data.projectile,x:a.x+f.x*.65,z:a.z+f.z*.65,y:a.y+height,
    angle:a.angle,vx:f.x*data.projectileSpeed,vz:f.z*data.projectileSpeed,age:0,life:3,data:{...data,hit:new Set()},length:data.projectile==='greatArrow'?1.65:.55};
  world.projectiles.push(projectile);world.emit('projectileFired',a,{projectile:projectile.kind});
}
export function updateProjectiles(world,dt){
  for(const b of world.projectiles){
    const last={x:b.x,z:b.z};b.x+=b.vx*dt;b.z+=b.vz*dt;b.age+=dt;
    const p=world.player;
    if(p.hp>0&&!b.data.hit.has(p.id)&&segmentDistance(p,last,b)<.38&&b.y>p.y+.12&&b.y<p.y+1.95){
      // The point of impact determines the shield-facing check even if the shooter has moved.
      const from={...b.owner,x:last.x,z:last.z,angle:b.angle};
      world.hit(from,p,b.data);b.data.hit.add(p.id);b.age=b.life;
    }
    if(world.ground(b.x,b.z)>b.y)b.age=b.life;
  }
  world.projectiles=world.projectiles.filter(b=>b.age<b.life&&Math.abs(b.x)<13&&Math.abs(b.z)<13);
}
