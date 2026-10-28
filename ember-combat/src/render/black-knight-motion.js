import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/math.js';
import { attackFrame, attackSweep } from '../combat/attack-motion.js';

export function poseBlackKnight(rig,clock){
  const a=rig.actor,t=a.time,d=attackFrame(a.data,t);
  if(!['idle','guard','attack'].includes(a.state))return;
  const direction=new THREE.Vector3(-.13,.76,.64);
  rig.spine.rotation.x=.09;rig.head.rotation.x=-.07;
  rig.rArm.rotation.set(-.25,-.18,-.14);rig.rElbow.rotation.x=-.55;
  let shieldReach=0,shieldLift=0;
  if(a.state==='attack'){
    const wind=smooth((t-(d.poseStart||0))/(d.windup-(d.poseStart||0))),swing=smooth((t-d.windup)/d.active);
    const recover=smooth((t-d.windup-d.active)/d.recovery),weight=1-recover,load=wind*weight;
    rig.body.position.y-=.08*load;
    rig.rLeg.rotation.x=-.30*load;rig.lLeg.rotation.x=.32*load;
    rig.rKnee.rotation.x=.22*load;rig.lKnee.rotation.x=.12*load;
    shieldLift=.06*load;
    if(d.motion==='slash'){
      const sign=d.combo===1?-1:1,arc=attackSweep(d,t);
      rig.spine.rotation.y=lerp(-.64*sign,.82*sign,swing)*load;
      rig.rArm.rotation.set(lerp(-1.05,-.85,swing)*load,lerp(-1.0*sign,1.10*sign,swing)*load,-.30*load);
      rig.rElbow.rotation.x=lerp(-1.25,-.20,swing)*load;
      direction.set(Math.sin(arc),lerp(.25,-.08,swing),Math.cos(arc));
    }else if(d.motion==='overhead'){
      rig.rArm.rotation.set(lerp(-2.70,-.75,swing)*load,0,-.13);
      rig.rElbow.rotation.x=lerp(-.85,-.12,swing)*load;
      rig.spine.rotation.x=lerp(-.22,.60,swing)*load;
      const arc=lerp(-.40,2.10,swing);direction.set(0,Math.cos(arc),Math.sin(arc));
      rig.body.position.y-=.12*swing*weight;
    }else if(d.motion==='underhand'){
      rig.spine.rotation.set(lerp(.32,-.22,swing)*load,lerp(-.80,1.05,swing)*load,0);
      rig.rArm.rotation.set(lerp(.25,-2.35,swing)*load,lerp(-.75,.20,swing)*load,-.25*load);
      rig.rElbow.rotation.x=lerp(-.25,-.45,swing)*load;
      const arc=lerp(-1.12,1.28,swing);direction.set(-.18,Math.sin(arc),Math.cos(arc));
      rig.body.position.y+=.12*swing*weight;
    }else if(d.motion==='shieldBash'){
      shieldReach=Math.sin(swing*Math.PI*.8)*load;shieldLift=.07*load;
      rig.spine.rotation.set(.16*load,lerp(.35,-.45,swing)*load,-.08*load);
      rig.rArm.rotation.set(.15,0,-.20);direction.set(-.3,.45,.84);
      rig.lLeg.rotation.x=-.38*load;rig.rLeg.rotation.x=.35*load;
    }else{
      rig.spine.rotation.y=lerp(-.50,.26,swing)*load;
      rig.spine.rotation.x=lerp(.02,.30,swing)*load;
      rig.rArm.rotation.set(lerp(-.30,-1.48,swing)*load,-.15*load,-.08);
      rig.rElbow.rotation.x=lerp(-1.55,-.08,swing)*load;
      // Draw the point back during charge, then extend on the impact frame.
      direction.set(lerp(-.45,0,wind),lerp(.55,0,wind),1);
      if(a.data.approach&&t<d.windup){
        const run=Math.sin(t*15),amp=.42*Math.sin(clamp(t/d.windup,0,1)*Math.PI);
        rig.rLeg.rotation.x=run*amp;rig.lLeg.rotation.x=-run*amp;
        rig.rKnee.rotation.x=Math.max(0,-run)*amp;rig.lKnee.rotation.x=Math.max(0,run)*amp;
        rig.body.position.y+=Math.abs(Math.sin(t*15))*.035;
      }
    }
    direction.normalize().lerp(new THREE.Vector3(-.13,.76,.64),recover);
  }
  direction.normalize();
  if(a.state==='attack'&&['overhead','underhand'].includes(d.motion)){
    rig.root.updateMatrixWorld(true);
    const hand=rig.rHand.getWorldPosition(new THREE.Vector3());
    const floorY=clamp((a.y+.055-hand.y)/(2.18*rig.root.scale.x),-.98,.98);
    if(direction.y<floorY){
      const horizontal=Math.hypot(direction.x,direction.z)||1,scale=Math.sqrt(1-floorY*floorY)/horizontal;
      direction.set(direction.x*scale,floorY,direction.z*scale);
    }
  }
  rig.aimWeapon(direction);
  if(!a.guard&&!a.twoHand){
    rig.solveLeftArm(new THREE.Vector3(.39-shieldReach*.25,.02+shieldLift,.25+shieldReach*.34),new THREE.Vector3(.7,-.5,-.2));
    rig.root.updateMatrixWorld(true);
    const facing=rig.root.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.08,-.16,.04)));
    rig.shield.quaternion.copy(rig.lHand.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(facing));
    rig.shield.position.copy(new THREE.Vector3(.05,.08,.13).applyQuaternion(rig.shield.quaternion));
  }
}
