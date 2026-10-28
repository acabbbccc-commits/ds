import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/math.js';
import { attackFrame, attackSweep } from '../combat/attack-motion.js';

function faceWeapon(rig,direction){
  const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),direction.clone().normalize());
  rig.root.updateMatrixWorld(true);
  q.premultiply(rig.root.getWorldQuaternion(new THREE.Quaternion()));
  rig.weapon.quaternion.copy(rig.weapon.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
}
function rightHand(rig,target){
  const start=rig.rArm.position.clone(),delta=target.clone().sub(start),dist=clamp(delta.length(),.06,.645),dir=delta.normalize();
  const along=(.35*.35-.30*.30+dist*dist)/(2*dist),height=Math.sqrt(Math.max(0,.35*.35-along*along));
  const pole=new THREE.Vector3(-1,-.4,-.1);pole.addScaledVector(dir,-pole.dot(dir)).normalize();
  const elbow=start.clone().addScaledVector(dir,along).addScaledVector(pole,height);
  rig.rArm.quaternion.setFromUnitVectors(new THREE.Vector3(0,-1,0),elbow.clone().sub(start).normalize());
  rig.rElbow.quaternion.setFromUnitVectors(new THREE.Vector3(0,-1,0),target.clone().sub(elbow).normalize().applyQuaternion(rig.rArm.quaternion.clone().invert()));
}
export function poseKnight(rig,clock){
  const a=rig.actor,spec=rig.knightModel,t=a.time,d=attackFrame(a.data,t),attacking=a.state==='attack';
  const ranged=!!a.ranged;
  rig.body.position.x=0;rig.rHand.rotation.set(0,0,0);rig.lHand.rotation.set(0,0,0);
  rig.knightMelee.visible=!ranged;rig.knightMelee.scale.setScalar(1);
  if(rig.knightRanged){
    if(ranged){rig.weapon.add(rig.knightRanged);rig.knightRanged.position.set(0,0,0);rig.knightRanged.rotation.set(0,0,0);}
    else{rig.spine.add(rig.knightRanged);rig.knightRanged.position.set(0,.10,-.35);rig.knightRanged.rotation.set(-Math.PI/2,0,.20);}
    rig.knightRanged.visible=true;
  }
  const greatbow=ranged&&a.type==='silverGreatbow';
  (greatbow?rig.lHand:rig.rHand).add(rig.weapon);rig.weapon.position.set(0,0,0);
  rig.shield.scale.set(1,1,1);
  if(attacking&&d.motion==='switch'){poseSwitch(rig,t,d);return;}
  if(rig.cape){rig.cape.rotation.x=.12+Math.sin(clock*2.4+a.id)*.025+Math.abs(rig.spine.rotation.y)*.12+a.speed*.035;rig.cape.rotation.z=Math.sin(clock*2.0)*.03;}
  if(!['idle','guard','attack'].includes(a.state))return;
  const idle=new THREE.Vector3(spec.family==='heavy'?-.13:a.type==='silverSpear'?-.16:-.10,a.type==='silverSpear'?.78:.80,.60).normalize();
  let direction=idle.clone(),shieldReach=0,shieldLift=0;
  if(!a.guard){rig.rArm.rotation.set(-.23,-.15,-.12);rig.rElbow.rotation.x=-.55;}
  if(attacking){
    const wind=smooth((t-(d.poseStart||0))/Math.max(.01,d.windup-(d.poseStart||0))),swing=smooth((t-d.windup)/Math.max(.01,d.active));
    const recover=smooth((t-d.windup-d.active)/Math.max(.01,d.recovery)),weight=1-recover,load=wind*weight;
    rig.body.position.y-=.065*load;rig.rLeg.rotation.x=-.26*load;rig.lLeg.rotation.x=.30*load;
    rig.rKnee.rotation.x=.16*load;rig.lKnee.rotation.x=.12*load;
    if(d.motion==='slash'){
      const sign=d.combo===1?-1:1,arc=attackSweep(d,t);
      rig.spine.rotation.y=lerp(-.68*sign,.85*sign,swing)*load;
      rig.rArm.rotation.set(lerp(-1.0,-.79,swing)*load,lerp(-1.1*sign,1.17*sign,swing)*load,-.23*load);
      rig.rElbow.rotation.x=lerp(-1.36,-.16,swing)*load;
      direction.set(Math.sin(arc),lerp(.22,-.08,swing),Math.cos(arc));
      if(d.spin){
        rig.body.rotation.y=lerp(-.30*wind,-Math.PI*2,swing);
        rig.spine.rotation.y=.32*load;rig.spine.rotation.z=-.12*Math.sin(swing*Math.PI)*weight;
        const step=Math.sin(swing*Math.PI*2);
        rig.rLeg.rotation.set(-.35*step,.35*step,0);rig.lLeg.rotation.set(.35*step,-.35*step,0);
        rig.rKnee.rotation.x=Math.max(0,step)*.5;rig.lKnee.rotation.x=Math.max(0,-step)*.5;
        rig.body.position.y-=Math.sin(swing*Math.PI)*.09*weight;
        rig.rArm.rotation.y=-.45*load;
      }
    }else if(d.motion==='overhead'){
      rig.rArm.rotation.set(lerp(-2.65,-.70,swing)*load,-.12,-.15);rig.rElbow.rotation.x=lerp(-1.12,-.09,swing)*load;
      rig.spine.rotation.x=lerp(-.24,.56,swing)*load;rig.body.position.y-=.10*swing*weight;
      const arc=lerp(-.40,2.14,swing);direction.set(0,Math.cos(arc),Math.sin(arc));
    }else if(d.motion==='shieldBash'){
      shieldReach=Math.sin(swing*Math.PI*.8)*load;
      rig.spine.rotation.set(.22*load,lerp(.34,-.40,swing)*load,-.07*load);
      rig.rArm.rotation.set(.10,0,-.22);direction.copy(idle);rig.lLeg.rotation.x=-.35*load;
    }else if(d.motion==='thrust'){
      rig.spine.rotation.set(lerp(.02,.28,swing)*load,lerp(-.44,.18,swing)*load,0);
      rig.rArm.rotation.set(lerp(-.38,-1.47,swing)*load,-.10*load,-.07);
      rig.rElbow.rotation.x=lerp(-1.52,-.04,swing)*load;
      direction.set(0,lerp(.15,0,swing),1);
      if(d.shieldLift)shieldLift=.40*load;
    }else if(d.motion==='parryStance'){
      rig.rArm.rotation.set(-.92,-.08,-.09);rig.rElbow.rotation.x=-1.25;
      direction.set(-.04,.30,1);shieldLift=.16*wind;
      rig.spine.rotation.y=-.22*wind;rig.rLeg.rotation.x=-.18;rig.lLeg.rotation.x=.20;
    }else if(d.motion==='switch'){
      rig.rArm.rotation.set(.12,-.75*Math.sin(wind*Math.PI),-.22);rig.spine.rotation.y=-.24*Math.sin(wind*Math.PI);
      direction.set(-.25,.5,-.5);shieldLift=-.06;
    }
    // Family-specific weight transfer and diagonals retain the shared contact sweep.
    if(spec.family==='balder'&&d.motion==='slash'&&!d.twoHanded){
      direction.y=lerp(d.combo===1?-.28:.42,d.combo===1?.36:-.32,swing);
      rig.spine.rotation.z=lerp(-.12,.14,swing)*load;
      rig.rLeg.rotation.x-=.18*swing*weight;rig.lKnee.rotation.x+=.20*swing*weight;
    }
    if(spec.family==='balder'&&d.motion==='thrust'){
      rig.rHand.rotation.y=lerp(-.30,.06,swing)*load;
      rig.spine.rotation.z=-.08*load;rig.rKnee.rotation.x+=.20*swing*weight;
      rig.rElbow.rotation.x-=.30*recover*(1-recover);
    }
    if(spec.family==='heavy'){
      const great=a.type==='heavyGreatsword',brace=Math.sin(wind*Math.PI*.5)*weight;
      rig.body.position.y-=.09*brace;rig.spine.rotation.x+=lerp(-.18,great?.32:.24,swing)*brace;
      rig.rLeg.rotation.z=-.10*brace;rig.lLeg.rotation.z=.10*brace;
      rig.rKnee.rotation.x+=.28*swing*weight;rig.lKnee.rotation.x+=.22*(1-swing)*brace;
      rig.spine.rotation.z+=(great?-.14:.12)*brace;
      if(d.motion==='slash'){direction.y=lerp(great?.46:.20,-.12,swing);rig.rElbow.rotation.x-=.35*(1-swing)*brace;}
      if(great&&d.motion==='overhead'){rig.rArm.rotation.y=-.28*brace;direction.x=-.12*(1-swing);}
      if(a.data.approach){rig.spine.rotation.x+=.24*brace;rig.lArm.rotation.x-=.20*brace;}
    }
    if(d.counterOnly){
      // Catch with the offhand, drive the rapier from the hip, then withdraw.
      rig.body.position.y-=.08*load;rig.spine.rotation.set(.35*swing*weight,-.32*(1-swing)*load,0);
      rightHand(rig,new THREE.Vector3(lerp(-.30,-.10,swing),lerp(-.04,.13,swing),lerp(.05,.55,swing)));
      rig.rHand.rotation.y=-.20*load;
      rig.rLeg.rotation.x=-.40*load;rig.lKnee.rotation.x=.32*load;
      direction.set(0,.02,1);
    }
    if(d.shieldLift){
      // Raise the shield above the weapon and draw the point under its rim.
      shieldLift=.43*load;rig.rArm.rotation.x=lerp(-.70,-1.46,swing)*load;
      rig.rElbow.rotation.x=lerp(-1.15,-.08,swing)*load;direction.set(0,-.04,1);
      rig.rLeg.rotation.x=-.35*load;rig.lKnee.rotation.x=.23*load;
    }
    if(a.data.approach&&t<d.windup){const phase=t*(spec.family==='heavy'?9:16),amp=.44*Math.sin(clamp(t/d.windup,0,1)*Math.PI);rig.rLeg.rotation.x=Math.sin(phase)*amp;rig.lLeg.rotation.x=-Math.sin(phase)*amp;rig.rKnee.rotation.x=Math.max(0,-Math.sin(phase))*.45;rig.lKnee.rotation.x=Math.max(0,Math.sin(phase))*.45;rig.body.position.y+=Math.abs(Math.sin(phase))*.035;}
    if(a.data.attackId==='runningSlash'&&t<d.windup){
      rig.rArm.rotation.set(-2.35-.30*wind,-.22,-.18);rig.rElbow.rotation.x=-.90;
      const carry=lerp(-1.10,-.40,wind);direction.set(-.08,Math.cos(carry),Math.sin(carry));
      rig.spine.rotation.x=.22;rig.spine.rotation.y=-.20;rig.lArm.rotation.x=-.35;
    }
    if(!['parryStance','switch'].includes(d.motion))direction.normalize().lerp(idle,1-load).normalize();
    if(d.twoHanded){rig.solveOffhand(load);}
  }
  if(ranged){
    const draw=attacking?smooth(t/a.data.windup)*(1-smooth((t-a.data.windup)/.12)):0;
    rig.spine.rotation.y=greatbow?-.30:.0;
    if(greatbow){
      rig.solveLeftArm(new THREE.Vector3(.18,.17,.51),new THREE.Vector3(.7,-.3,0));
      rightHand(rig,new THREE.Vector3(.13,.17,.51-.59*draw));
      const positions=rig.bowString.geometry.attributes.position;positions.setXYZ(1,0,0,-.59*draw);positions.needsUpdate=true;
      rig.bowArrow.position.z=-.59*draw;rig.bowArrow.visible=!attacking||t<=a.data.windup||t>a.data.windup+.75;
    }else{
      const reload=attacking?clamp((t-a.data.windup-.12)/Math.max(.1,a.data.recovery-.12),0,1):0;
      const lower=Math.sin(reload*Math.PI),cock=smooth(reload/.45),seat=smooth((reload-.45)/.25);
      rightHand(rig,new THREE.Vector3(-.16,.12-.22*lower,.43-.10*lower));
      rig.solveLeftArm(new THREE.Vector3(.06,.08-.25*lower,lerp(.47,-.05,cock)+.45*seat),new THREE.Vector3(.7,-.4,0));
      faceWeapon(rig,new THREE.Vector3(0,-.50*lower,1));
      if(rig.crossbowBolt)rig.crossbowBolt.visible=!attacking||t<=a.data.windup||reload>.75;
      return;
    }
    faceWeapon(rig,new THREE.Vector3(0,0,1));return;
  }
  if(attacking&&d.motion==='overhead'){
    rig.root.updateMatrixWorld(true);
    const hand=rig.rHand.getWorldPosition(new THREE.Vector3()),length=a.type==='heavyMace'?1.35:1.90;
    const floor=clamp((a.y+.055-hand.y)/(length*spec.scale),-.98,.98);
    if(direction.y<floor){const scale=Math.sqrt(1-floor*floor)/(Math.hypot(direction.x,direction.z)||1);direction.set(direction.x*scale,floor,direction.z*scale);}
  }
  rig.aimWeapon(direction);
  if(attacking&&d.twoHanded){
    rig.solveOffhand(smooth(t/Math.max(.1,d.windup))*(1-smooth((t-d.windup-d.active)/d.recovery)));
    rig.lHand.add(rig.shield);rig.shield.position.set(.24,-.25,-.08);rig.shield.rotation.set(0,1.2,.15);
  }
  else if(!a.guard){
    rig.solveLeftArm(d.counterOnly?new THREE.Vector3(.08,.14,.53):new THREE.Vector3(.36-shieldReach*.20,.01+shieldLift,.23+shieldReach*.36),new THREE.Vector3(.7,-.5,-.2));
    rig.root.updateMatrixWorld(true);
    const q=rig.root.getWorldQuaternion(new THREE.Quaternion());
    q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.08-shieldLift*.8,-.12,.03)));
    rig.shield.quaternion.copy(rig.lHand.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
    rig.shield.position.copy(new THREE.Vector3(.05,.08,.13).applyQuaternion(rig.shield.quaternion));
  }
}

function poseSwitch(rig,t,d){
  const stow=smooth(t/Math.max(.1,d.windup)),draw=smooth((t-d.windup)/Math.max(.1,d.recovery));
  rig.rHand.add(rig.weapon);rig.weapon.position.set(0,0,0);
  rig.spine.rotation.y=lerp(-.28,.12,draw)*Math.sin((t/d.duration)*Math.PI);
  rig.rArm.rotation.set(lerp(.30,-.25,draw),-.40*(1-draw),-.1);rig.rElbow.rotation.x=lerp(-1.15,-.55,draw);
  rig.solveLeftArm(new THREE.Vector3(.20,.10,.48-.64*stow),new THREE.Vector3(.7,-.4,-.2));
  if(rig.knightRanged){
    rig.spine.add(rig.knightRanged);rig.knightRanged.visible=true;
    rig.knightRanged.position.set(lerp(.20,0,stow),.10,lerp(.48,-.35,stow));
    rig.knightRanged.rotation.set(-Math.PI/2*stow,0,.20*stow);
  }
  rig.knightMelee.visible=draw>0;rig.knightMelee.scale.setScalar(Math.max(.001,draw));
  faceWeapon(rig,new THREE.Vector3(-.1,lerp(-.7,.80,draw),lerp(-.1,.6,draw)));
  rig.shield.visible=rig.actor.type==='silverGreatbow'&&draw>0;
  rig.shield.scale.setScalar(Math.max(.001,draw));
}
