import * as THREE from 'three';
import { smooth, lerp, clamp } from '../core/math.js';
import { attachArmor,attachWeapon,attachShield,attachRanged,disposeSlot } from './equipment-models.js';
import { WEAPONS } from '../data/weapons.js';
import { validateActorEquipment,validateExecution,resolveMotion } from '../combat/equipment-validation.js';
import { poseBlackKnight } from './black-knight-motion.js';
import { poseKnight } from './knight-motion.js';
import { attackSweep } from '../combat/attack-motion.js';

const boxGeo=new THREE.BoxGeometry(1,1,1);
function part(parent,material,size,pos) { const m=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),material);m.scale.set(...size);m.position.set(...pos);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m; }
function joint(parent,pos) { const j=new THREE.Group();j.position.set(...pos);parent.add(j);return j; }
function mat(color,metalness=.1) {return new THREE.MeshStandardMaterial({color,roughness:.68,metalness,flatShading:true});}
export class Rig {
  constructor(actor) {
    this.actor=actor;this.root=new THREE.Group();this.root.userData.actor=actor;
    this.body=joint(this.root,[0,.95,0]);this.spine=joint(this.body,[0,.12,0]);this.head=joint(this.spine,[0,.53,0]);
    this.rArm=joint(this.spine,[-.34,.38,0]);this.lArm=joint(this.spine,[.34,.38,0]);
    this.rElbow=joint(this.rArm,[0,-.35,0]);this.lElbow=joint(this.lArm,[0,-.35,0]);
    this.rHand=joint(this.rElbow,[0,-.30,0]);this.lHand=joint(this.lElbow,[0,-.30,0]);
    this.rLeg=joint(this.body,[-.16,-.12,0]);this.lLeg=joint(this.body,[.16,-.12,0]);
    this.rKnee=joint(this.rLeg,[0,-.38,0]);this.lKnee=joint(this.lLeg,[0,-.38,0]);
    this.weapon=joint(this.rHand,[0,0,0]);this.shield=joint(this.lHand,[.08,.10,.14]);this.shieldBack=joint(this.spine,[0,.18,-.25]);
    this.flask=joint(this.rHand,[0,-.02,.02]);part(this.flask,mat(0xb98e32,.3),[.13,.18,.11],[0,0,0]);part(this.flask,mat(0xb6b6a2),[.07,.08,.07],[0,.12,0]);this.flask.visible=false;
    this.slots={};this.setEquipment();
    for(const key of ['body','spine','head','rArm','lArm','rElbow','lElbow','rHand','lHand','rLeg','lLeg','rKnee','lKnee','weapon','shield'])this[key].name=`${actor.type}_${key}`;
  }
  setEquipment(){
    const a=this.actor;validateActorEquipment(a,{phase:'equip'});
    const next={armor:a.armorSet||'knight',weapon:a.weapon,shield:a.shield,ranged:a.rangedModel||null};
    for(const [slot,id] of Object.entries(next))if(this.slots[slot]?.id!==id){
      const builders={armor:attachArmor,weapon:attachWeapon,shield:attachShield,ranged:attachRanged};
      const groups=builders[slot](this,id);if(this.slots[slot])disposeSlot(this.slots[slot].groups);this.slots[slot]={id,groups};
    }
    this.weaponType=a.weapon;this.knightModel=a.rangedModel?{family:WEAPONS[a.weapon].poseProfile.startsWith('silver')?'silver':'balder',scale:1}:null;
  }
  buildBasicWeapon(type,parent) {
    const weapon=this.weapon;this.weapon=parent;
    const steel=mat(0xc0c6c2,.85),edge=mat(0xe0ddd0,.8),leather=mat(0x392f25),brass=mat(0x8f7952,.6);
    const spear=type==='spear',great=type==='greatsword',dagger=type==='dagger';
    part(this.weapon,leather,[.07,.07,spear?1.7:.25],[0,0,spear?.34:.06]);
    if(spear){part(this.weapon,steel,[.11,.045,.42],[0,0,1.32]);part(this.weapon,brass,[.15,.07,.08],[0,0,1.08]);}
    else if(type==='axe'){part(this.weapon,steel,[.45,.12,.32],[-.10,0,.74]);part(this.weapon,edge,[.08,.14,.37],[-.31,0,.74]);}
    else if(type==='mace'){part(this.weapon,steel,[.08,.08,.72],[0,0,.34]);const head=new THREE.Mesh(new THREE.IcosahedronGeometry(.19,0),steel);head.position.z=.77;this.weapon.add(head);}
    else {const length=great?1.55:dagger?.48:1.0;part(this.weapon,steel,[great?.14:.085,.038,length],[0,0,.22+length/2]);part(this.weapon,edge,[.025,.045,length],[.045,0,.22+length/2]);part(this.weapon,brass,[.31,.07,.075],[0,0,.20]);part(this.weapon,brass,[.10,.09,.1],[0,0,-.10]);if(type==='curved')this.weapon.rotation.y=.08;}
    this.weapon=weapon;
  }
  update(dt,clock) {
    const a=this.actor;this.setEquipment();
    this.root.scale.setScalar(a.large?2.6:1);
    this.root.position.set(a.x,a.y+(a.visualJump||0),a.z);this.root.rotation.y=a.angle;
    const joints=[this.body,this.spine,this.head,this.rArm,this.lArm,this.rElbow,this.lElbow,this.rLeg,this.lLeg,this.rKnee,this.lKnee];
    for(const j of joints)j.rotation.set(0,0,0);
    this.body.position.set(0,.95,0);this.rHand.rotation.set(0,0,0);this.lHand.rotation.set(0,0,0);this.rHand.add(this.weapon);this.weapon.position.set(0,0,0);this.weapon.rotation.set(-.45,0,0);this.weapon.scale.setScalar(1);this.knightMelee.scale.setScalar(1);this.knightMelee.visible=true;
    this.rArm.rotation.set(-.18,0,-.1);this.rElbow.rotation.x=-.25;this.lArm.rotation.set(-.13,0,.10);this.lElbow.rotation.x=-.35;
    const breath=Math.sin(clock*2.4+a.id)*.012;this.spine.rotation.x=.05+breath;this.body.position.y+=breath;
    if(a.stamina<1)this.spine.rotation.x=.2;
    if(a.speed>.1 && ['idle','guard'].includes(a.state)){
      const phase=a.walkPhase,amp=Math.min(.75,a.speed*.18);this.rLeg.rotation.x=Math.sin(phase)*amp;this.lLeg.rotation.x=-Math.sin(phase)*amp;
      this.rKnee.rotation.x=Math.max(0,-Math.sin(phase))*.75;this.lKnee.rotation.x=Math.max(0,Math.sin(phase))*.75;
      this.body.position.y+=Math.abs(Math.cos(phase))*.035;this.spine.rotation.y=Math.sin(phase)*.07;
      this.rArm.rotation.x-=Math.sin(phase)*.12;this.lArm.rotation.x+=Math.sin(phase)*.12;
    }
    if(a.twoHand) {this.lArm.rotation.set(-1.05,-.7,-.45);this.lElbow.rotation.set(-.8,0,0);this.rArm.rotation.x=-.65;this.rElbow.rotation.x=-.6;this.weapon.rotation.x=-.4;this.spine.rotation.x=.13;}
    this.shield.visible=a.hasShield&&!['cast','item'].includes(a.state);
    this.shield.scale.set(a.shield==='tower'?1.3:a.shield==='cracked'?.7:1,a.shield==='tower'?1.5:a.shield==='cracked'?.7:1,1);
    this.flask.visible=a.state==='heal';
    if(a.twoHand){this.shieldBack.add(this.shield);this.shield.position.set(0,0,0);this.shield.rotation.set(0,Math.PI,0);}
    else{this.lHand.add(this.shield);this.shield.position.set(.08,.10,.14);this.shield.rotation.set(0,0,0);}
    if(a.guard || a.blockRecoil>0){const recoil=(a.blockRecoil||0)*.9;this.lArm.rotation.set(-.98+recoil,-.15,.08);this.lElbow.rotation.x=-.55;this.spine.rotation.y=-.14;this.spine.rotation.x=.11;this.rLeg.rotation.x=.12;this.lLeg.rotation.x=-.16;if(a.twoHand){this.rArm.rotation.x=-1.2;this.weapon.rotation.z=1.2;}}
    const t=a.time,d=a.data;
    if(a.state==='roll') {
      const p=clamp(t/a.duration,0,1),spin=smooth(Math.min(p/.72,1));
      const local=Math.atan2(d.dir.x,d.dir.z)-a.angle;
      this.body.rotation.y=local;this.body.rotation.x=spin*Math.PI*2;
      const heavy=d.rc==='heavy',light=d.rc==='light';
      this.body.rotation.z=light?0:Math.sin(spin*Math.PI*2)*(heavy?.35:.2);
      this.body.position.y=(heavy?.58:light?.86:.7)-Math.sin(p*Math.PI)*(heavy?.30:light?.14:.26);this.body.position.z=.08;
      if(light)this.body.position.y+=Math.sin(p*Math.PI)*(d.ninja?.65:.22);
      if(d.ninja){this.body.rotation.z=Math.sin(p*Math.PI)*.3;this.lLeg.rotation.x=-1.7;}
      this.rArm.rotation.x=-1.1;this.lArm.rotation.x=-1.1;this.rElbow.rotation.x=-1.6;this.lElbow.rotation.x=-1.6;
      this.rLeg.rotation.x=-1.25;this.lLeg.rotation.x=-1.1;this.rKnee.rotation.x=1.9;this.lKnee.rotation.x=1.9;this.spine.rotation.x=.45;
      if(p>.72){const stand=smooth((p-.72)/.28);this.rLeg.rotation.x*=1-stand;this.lLeg.rotation.x*=1-stand;this.rKnee.rotation.x*=1-stand;this.lKnee.rotation.x*=1-stand;this.spine.rotation.x*=1-stand;}
    } else if(a.state==='backstep'){this.spine.rotation.x=.22;this.body.position.y+=Math.sin(t/a.duration*Math.PI)*.13;this.rLeg.rotation.x=-.5*Math.sin(t/a.duration*Math.PI);}
    else if(['stagger','guardbreak','parried','recoil'].includes(a.state)) {
      const w=Math.sin(clamp(t/a.duration,0,1)*Math.PI)*.7;this.spine.rotation.x=-w;this.head.rotation.x=-w*.5;this.rArm.rotation.z=-w*.7;this.lArm.rotation.z=w*1.5;this.lArm.rotation.x=-.5;this.rKnee.rotation.x=w*.6;
    } else if(a.state==='kick'){const p=Math.sin(clamp(t/.6,0,1)*Math.PI);this.lLeg.rotation.x=-1.3*p;this.lKnee.rotation.x=.8*(1-p);this.spine.rotation.x=-.2*p;}
    else if(a.state==='critical') {const stab=smooth((t-.48)/.28)*(1-smooth((t-1.35)/.45));this.rArm.rotation.x=lerp(-.5,-1.5,stab);this.rElbow.rotation.x=lerp(-1.2,-.1,stab);this.spine.rotation.x=.2*stab;this.weapon.rotation.x=0;this.body.position.z=stab*.18;}
    else if(a.state==='victim'){this.spine.rotation.x=t<1.3?.45:-.5*smooth((t-1.3)/.4);this.body.position.y-=smooth((t-1.5)/.7)*.55;this.rKnee.rotation.x=.8;this.lKnee.rotation.x=.8;}
    else if(a.state==='heal'){this.rArm.rotation.x=-1.9;this.rElbow.rotation.x=-1.25;this.head.rotation.x=-.3;this.weapon.visible=false;}
    else if(a.state==='item'){const p=Math.sin(clamp(t/a.duration,0,1)*Math.PI);this.lArm.rotation.x=-1.6*p;this.lElbow.rotation.x=-1.3*p;this.spine.rotation.x=.13;}
    else if(a.state==='cast'){const p=smooth(t/.65)*(1-smooth((t-1.2)/.6));this.lArm.rotation.x=-1.6*p;this.lElbow.rotation.x=-.35*p;this.lArm.rotation.y=-.3*p;this.spine.rotation.x=-.1*p;}
    else if(a.state==='parry'){const p=smooth(t/.25)*(1-smooth((t-.3)/.5));this.lArm.rotation.set(-.95,-1.5*p,.35*p);this.lElbow.rotation.x=-.45;this.spine.rotation.y=-.3*p;}
    else if(a.state==='plunge'){this.rArm.rotation.x=-1.05;this.rElbow.rotation.x=-.2;this.weapon.rotation.x=1.5;this.rLeg.rotation.x=-.7;this.rKnee.rotation.x=1.2;this.spine.rotation.x=.4;}
    else if(a.state==='landing'){const w=1-smooth(t/a.duration);this.body.position.y-=w*.35;this.spine.rotation.x=.65*w;this.rKnee.rotation.x=1.1*w;this.lKnee.rotation.x=1.1*w;this.rArm.rotation.x=-.8*w;this.weapon.rotation.x=1.2*w;}
    else if(a.state==='dead'){const p=smooth(t/1.2);this.body.rotation.x=-p*1.55;this.body.rotation.z=p*.3;this.body.position.y=.95-p*.7;this.rArm.rotation.z=-p*.8;this.lArm.rotation.z=p*.6;}
    this.weapon.visible=a.state!=='heal';
    if(a.state!=='attack'&&a.state!=='roll'&&a.state!=='dead'){
      let direction=new THREE.Vector3(.03,a.weapon==='spear'?.35:.92,a.weapon==='spear'?.94:.38);
      if(a.state==='attack'){
        const swing=smooth((t-d.windup)/Math.max(.001,d.active)),recover=smooth((t-d.windup-d.active)/Math.max(.001,d.recovery));
        if(d.motion==='thrust')direction.set(0,.02,1);
        else if(d.motion==='slash'){const arc=(d.combo===0?1:-1)*lerp(1.3,-1.3,swing);direction.set(Math.sin(arc),.08,Math.cos(arc));}
        else{const arc=lerp(.05,2.95,swing);direction.set(0,Math.cos(arc),Math.sin(arc));}
        direction.lerp(new THREE.Vector3(.03,.92,.38),recover).normalize();
      }else if(a.state==='critical')direction.set(0,0,1);
      else if(a.state==='plunge'||a.state==='landing')direction.set(0,-1,0);
      else if(a.guard&&a.twoHand)direction.set(.9,.3,.3);
      this.aimWeapon(direction);
    }
    if(a.state==='attack'){validateExecution(a,{phase:'render'});resolveMotion(a.data,a.time,{actor:a,phase:'render'})(this,clock);}
    else if(WEAPONS[a.weapon].poseProfile==='blackKnight')poseBlackKnight(this,clock);
    else if(WEAPONS[a.weapon].poseProfile!=='basic'||a.rangedModel)poseKnight(this,clock);
    const color=a.buff==='fire'?0xdc5a12:a.buff==='lightning'?0xa8d9ff:a.buff==='magic'?0x247cdb:0x000000;
    for(const m of this.weapon.children)if(m.isMesh&&m.material.metalness>.5){m.material.emissive.setHex(color);m.material.emissiveIntensity=a.buff==='none'?0:.45;}
    this.armor.emissive.setHex(a.ironTimer>0?0x191c18:a.defenseBuff>0?0x122746:0x000000);this.armor.emissiveIntensity=.25;
    if(a.state==='parried'&&a.data.counterAttacker){const caught=smooth(t/.18);this.spine.rotation.x=.20*caught;this.head.rotation.x=.18*caught;this.lArm.rotation.set(-.7,0,.5*caught);this.rArm.rotation.set(-.4,0,-.4*caught);}
    if((a.twoHand||a.state==='stance')&&a.state!=='heal'&&a.state!=='roll'&&a.state!=='dead')this.solveOffhand(a.state==='stance'?(a.twoHand?smooth(t/a.duration):1-smooth(t/a.duration)):1);
    if(a.hasShield&&!a.twoHand&&(a.guard||((a.blockRecoil||0)>0&&['idle','guard'].includes(a.state))))this.poseShieldGuard();
    if(this.tabard)this.tabard.rotation.x=-this.rLeg.rotation.x*.2;
    if(this.cape){this.cape.rotation.x=.12+Math.sin(clock*2.4+a.id)*.025+Math.abs(this.spine.rotation.y)*.12+a.speed*.035;this.cape.rotation.z=Math.sin(clock*2)*.03;}
  }
  poseBasicAttack(preload=false){
    const a=this.actor,t=a.time,d=a.data;
      const wind=smooth(t/Math.max(.001,d.windup)),swing=smooth((t-d.windup)/Math.max(.001,d.active)),recover=smooth((t-d.windup-d.active)/Math.max(.001,d.recovery)),weight=1-recover;
      const alternate=d.combo===1?-1:1;
      if(d.motion==='slash') {
        this.spine.rotation.y=(lerp(-.75*alternate,1.05*alternate,swing)*wind)*weight;
        this.rArm.rotation.set(lerp(-1.15,-.7,swing)*wind*weight,lerp(-1.25*alternate,1.35*alternate,swing)*wind*weight,lerp(-.4,.65,swing)*wind*weight);
        this.rElbow.rotation.x=lerp(-1.5,-.18,swing)*wind*weight;
        this.weapon.rotation.x=lerp(-.25,.15,swing);
        this.weapon.rotation.y=lerp(-.9*alternate,.8*alternate,swing)*weight;
      } else if(d.motion==='thrust') {
        this.spine.rotation.y=lerp(-.5,.3,swing)*wind*weight;this.spine.rotation.x=.12+swing*.18*weight;
        this.rArm.rotation.set(lerp(-.5,-1.55,swing)*wind*weight,-.15*weight,0);this.rElbow.rotation.x=lerp(-1.5,-.05,swing)*wind*weight;this.weapon.rotation.x=.04;
      } else {
        this.rArm.rotation.set(lerp(-2.8,-.7,swing)*wind*weight,0,-.12);this.rElbow.rotation.x=lerp(-.7,-.2,swing)*wind*weight;this.spine.rotation.x=lerp(-.25,.65,swing)*wind*weight;this.weapon.rotation.x=-.1;
      }
      this.rLeg.rotation.x=-.3*wind*weight;this.lLeg.rotation.x=.25*wind*weight;this.rKnee.rotation.x=.22*wind*weight;this.body.position.y-=.08*wind*weight;
      if(a.twoHand){this.lArm.rotation.x=this.rArm.rotation.x+.05;this.lArm.rotation.y=this.rArm.rotation.y-.65;this.lElbow.rotation.x=this.rElbow.rotation.x-.25;}
    const direction=new THREE.Vector3();
    if(d.motion==='thrust')direction.set(0,.02,1);
    else if(d.motion==='slash'){const arc=preload?(d.combo===0?1:-1)*lerp(1.3,-1.3,swing):attackSweep(d,t);direction.set(Math.sin(arc),.08,Math.cos(arc));}
    else{const arc=lerp(.05,2.95,swing);direction.set(0,Math.cos(arc),Math.sin(arc));}
    this.aimWeapon(direction.lerp(new THREE.Vector3(.03,.92,.38),recover).normalize());
  }
  poseShieldGuard(){
    const recoil=clamp((this.actor.blockRecoil||0)/.25,0,1);
    // DS1: elbow tucked below the shoulder, forearm across the chest behind the shield.
    this.solveLeftArm(new THREE.Vector3(.12,.16+recoil*.025,.43-recoil*.10),new THREE.Vector3(.65,-.65,-.15));
    this.root.updateMatrixWorld(true);
    // Shield +Z faces the opponent and +Y stays upright, independent of the bent arm.
    const facing=this.root.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.06-recoil*.12,-.10,-.05)));
    this.shield.quaternion.copy(this.lHand.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(facing));
    // The palm meets the rear grip; the shield face stays clear of the gauntlet and torso.
    this.shield.position.copy(new THREE.Vector3(.06,.09,.12).multiply(this.shield.scale).applyQuaternion(this.shield.quaternion));
  }
  solveOffhand(weight=1){
    this.root.updateMatrixWorld(true);
    // Keep the authored blade direction. Move the main hand only as far as
    // necessary for both fixed-length arms to reach their declared grips.
    const orientation=this.weapon.getWorldQuaternion(new THREE.Quaternion());
    const target=this.spine.worldToLocal(this.rHand.getWorldPosition(new THREE.Vector3()));
    const offhand=this.spine.worldToLocal(this.weapon.localToWorld(new THREE.Vector3(...WEAPONS[this.actor.weapon].grip.offhand)));
    const offset=offhand.sub(target),leftCenter=this.lArm.position.clone().sub(offset),rightCenter=this.rArm.position;
    for(let i=0;i<8;i++)for(const center of [rightCenter,leftCenter]){
      const delta=target.clone().sub(center);if(delta.length()>.645)target.copy(center).add(delta.setLength(.645));
    }
    const pole=this.spine.worldToLocal(this.rElbow.getWorldPosition(new THREE.Vector3())).sub(rightCenter);
    this.solveArm('r',target,pole,weight);
    this.root.updateMatrixWorld(true);
    this.weapon.quaternion.copy(this.weapon.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(orientation));
    this.root.updateMatrixWorld(true);
    const grip=this.spine.worldToLocal(this.weapon.localToWorld(new THREE.Vector3(...WEAPONS[this.actor.weapon].grip.offhand)));
    this.solveLeftArm(grip,new THREE.Vector3(0,-.3,-1),weight);
  }
  solveLeftArm(target,poleDirection,weight=1){
    this.solveArm('l',target,poleDirection,weight);
  }
  solveArm(side,target,poleDirection,weight=1){
    const arm=this[`${side}Arm`],forearm=this[`${side}Elbow`];
    const start=arm.position.clone(),delta=target.clone().sub(start);const dist=Math.min(.645,Math.max(.06,delta.length()));const dir=delta.normalize();
    const along=(.35*.35-.30*.30+dist*dist)/(2*dist),height=Math.sqrt(Math.max(0,.35*.35-along*along));
    let pole=poleDirection.clone().addScaledVector(dir,-poleDirection.dot(dir));
    if(pole.lengthSq()<1e-8){pole=Math.abs(dir.x)<.9?new THREE.Vector3(1,0,0):new THREE.Vector3(0,0,1);pole.addScaledVector(dir,-pole.dot(dir));}
    pole.normalize();
    const elbow=start.clone().addScaledVector(dir,along).addScaledVector(pole,height);
    const originalArm=arm.quaternion.clone(),originalElbow=forearm.quaternion.clone();
    arm.quaternion.setFromUnitVectors(new THREE.Vector3(0,-1,0),elbow.clone().sub(start).normalize());
    const localDir=target.clone().sub(elbow).normalize().applyQuaternion(arm.quaternion.clone().invert());
    forearm.quaternion.setFromUnitVectors(new THREE.Vector3(0,-1,0),localDir);
    arm.quaternion.slerpQuaternions(originalArm,arm.quaternion.clone(),weight);forearm.quaternion.slerpQuaternions(originalElbow,forearm.quaternion.clone(),weight);
  }
  dispose(){
    const geos=new Set(),mats=new Set(),textures=new Set();
    this.root.traverse(o=>{if(o.geometry&&o.geometry!==boxGeo)geos.add(o.geometry);if(o.material)for(const m of [o.material].flat()){mats.add(m);if(m.map)textures.add(m.map);}});
    for(const g of geos)g.dispose();for(const m of mats)m.dispose();for(const t of textures)t.dispose();
  }
  aimWeapon(direction){this.root.updateMatrixWorld(true);direction.applyQuaternion(this.root.getWorldQuaternion(new THREE.Quaternion()));direction.applyQuaternion(this.weapon.parent.getWorldQuaternion(new THREE.Quaternion()).invert());this.weapon.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),direction.normalize());}
}
