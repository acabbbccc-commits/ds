import * as THREE from 'three';
import { smooth, lerp, clamp } from '../core/math.js';
import { buildBlackKnight } from './black-knight-model.js';
import { poseBlackKnight } from './black-knight-motion.js';
import { buildKnight } from './knight-model.js';
import { poseKnight } from './knight-motion.js';
import { ARMOR_SETS } from '../data/equipment.js';

const boxGeo=new THREE.BoxGeometry(1,1,1);
function part(parent,material,size,pos) { const m=new THREE.Mesh(boxGeo,material);m.scale.set(...size);m.position.set(...pos);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m; }
function joint(parent,pos) { const j=new THREE.Group();j.position.set(...pos);parent.add(j);return j; }
function mat(color,metalness=.1) {return new THREE.MeshStandardMaterial({color,roughness:.68,metalness,flatShading:true});}
export class Rig {
  constructor(actor) {
    this.actor=actor;this.root=new THREE.Group();this.root.userData.actor=actor;this.body=joint(this.root,[0,.95,0]);
    const player=actor.player,set=ARMOR_SETS[actor.armorSet]||ARMOR_SETS.knight,havel=player&&actor.armorSet==='havel';
    this.armor=mat(player?set.color:actor.type==='hollow'||actor.type==='torch'?0x63584c:0x555d58,havel?.08:.5);
    const cloth=mat(player?set.cloth:0x514133),leather=mat(0x342d28),skin=mat(0x8f7966),dark=mat(0x191d1d),edge=mat(havel?0xaaa58c:0xb6b6a2,havel?.1:.7);
    part(this.body,leather,[.38,.22,.25],[0,0,0]);
    this.spine=joint(this.body,[0,.12,0]);
    part(this.spine,this.armor,havel?[.69,.56,.43]:[.53,.48,.30],[0,.19,0]);part(this.spine,cloth,[.44,.13,.32],[0,-.03,.015]);
    part(this.spine,leather,[.56,.06,.34],[0,-.08,0]);
    this.head=joint(this.spine,[0,.53,0]);
    const helmet=new THREE.Mesh(havel?new THREE.CylinderGeometry(.22,.25,.43,6):new THREE.DodecahedronGeometry(.205,0),player?this.armor:skin);helmet.scale.set(.83,1.13,.9);helmet.position.y=.08;helmet.castShadow=true;this.head.add(helmet);
    if(havel){part(this.head,this.armor,[.35,.29,.19],[0,.035,.12]);for(const x of [-.09,0,.09])part(this.head,dark,[.026,.105,.015],[x,.09,.222]);part(this.head,edge,[.39,.055,.29],[0,.25,.04]);}
    else if(player||actor.hasShield) {part(this.head,this.armor,[.31,.19,.16],[0,.07,.08]);part(this.head,dark,[.265,.026,.012],[0,.1,.167]);part(this.head,edge,[.023,.17,.02],[0,.04,.174]);}
    else {part(this.head,dark,[.2,.035,.025],[0,.12,.165]);part(this.head,dark,[.1,.04,.023],[0,.005,.17]);}
    this.rArm=joint(this.spine,[-.34,.38,0]);this.lArm=joint(this.spine,[.34,.38,0]);
    for(const arm of [this.rArm,this.lArm]) {part(arm,this.armor,[.21,.18,.26],[0,0,0]);part(arm,cloth,[.14,.31,.14],[0,-.20,0]);}
    if(havel){for(const arm of [this.rArm,this.lArm]){const shoulder=new THREE.Mesh(new THREE.DodecahedronGeometry(.25,0),this.armor);shoulder.scale.set(1,.78,1);shoulder.position.y=.03;shoulder.castShadow=true;arm.add(shoulder);}for(const x of [-.23,0,.23])part(this.spine,edge,[.055,.4,.025],[x,.19,.23]);}
    this.rElbow=joint(this.rArm,[0,-.35,0]);this.lElbow=joint(this.lArm,[0,-.35,0]);
    for(const elbow of [this.rElbow,this.lElbow]) {part(elbow,this.armor,havel?[.23,.29,.24]:[.14,.27,.16],[0,-.12,0]);part(elbow,leather,[.14,.12,.15],[0,-.28,0]);}
    this.rHand=joint(this.rElbow,[0,-.30,0]);this.lHand=joint(this.lElbow,[0,-.30,0]);
    this.rLeg=joint(this.body,[-.16,-.12,0]);this.lLeg=joint(this.body,[.16,-.12,0]);
    part(this.rLeg,cloth,[.21,.38,.24],[0,-.19,0]);part(this.lLeg,cloth,[.21,.38,.24],[0,-.19,0]);
    this.rKnee=joint(this.rLeg,[0,-.38,0]);this.lKnee=joint(this.lLeg,[0,-.38,0]);
    for(const knee of [this.rKnee,this.lKnee]) {part(knee,this.armor,havel?[.26,.37,.29]:[.18,.34,.21],[0,-.16,0]);part(knee,leather,[.22,.13,.35],[0,-.35,.07]);}
    this.weapon=joint(this.rHand,[0,0,0]);this.weaponType=null;this.setWeapon(actor.weapon);
    this.shield=new THREE.Group();this.lHand.add(this.shield);this.shield.position.set(.08,.10,.14);
    const shape=new THREE.Shape();shape.moveTo(-.31,.35);shape.lineTo(.31,.35);shape.lineTo(.29,-.08);shape.lineTo(0,-.48);shape.lineTo(-.29,-.08);shape.closePath();
    const sm=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.05,bevelEnabled:false}),this.armor);sm.castShadow=true;this.shield.add(sm);
    part(this.shield,edge,[.035,.65,.018],[0,.02,.061]);part(this.shield,edge,[.48,.035,.018],[0,.17,.061]);
    part(this.shield,leather,[.17,.04,.04],[-.06,-.09,-.10]);
    for(const x of [-.13,.01])part(this.shield,leather,[.025,.04,.10],[x,-.09,-.05]);
    this.shieldBack=joint(this.spine,[0,.18,-.25]);
    this.flask=joint(this.rHand,[0,-.02,.02]);
    const flaskMat=mat(0xb98e32,.3);part(this.flask,flaskMat,[.13,.18,.11],[0,0,0]);part(this.flask,edge,[.07,.08,.07],[0,.12,0]);this.flask.visible=false;
    // A short cloth tabard leaves the hips and knees readable while moving.
    this.tabard=part(this.body,cloth,[.34,.32,.05],[0,-.24,-.17]);
    if(actor.type==='blackKnight')buildBlackKnight(this);
    buildKnight(this);
  }
  setWeapon(type) {
    if(this.knightModel)return;
    if(this.weaponType===type)return;this.weaponType=type;this.weapon.clear();
    const steel=mat(0xc0c6c2,.85),edge=mat(0xe0ddd0,.8),leather=mat(0x392f25),brass=mat(0x8f7952,.6);
    const spear=type==='spear',great=type==='greatsword',dagger=type==='dagger';
    part(this.weapon,leather,[.07,.07,spear?1.7:.25],[0,0,spear?.34:.06]);
    if(spear){part(this.weapon,steel,[.11,.045,.42],[0,0,1.32]);part(this.weapon,brass,[.15,.07,.08],[0,0,1.08]);}
    else if(type==='axe'){part(this.weapon,steel,[.45,.12,.32],[-.10,0,.74]);part(this.weapon,edge,[.08,.14,.37],[-.31,0,.74]);}
    else if(type==='mace'){part(this.weapon,steel,[.08,.08,.72],[0,0,.34]);const head=new THREE.Mesh(new THREE.IcosahedronGeometry(.19,0),steel);head.position.z=.77;this.weapon.add(head);}
    else {const length=great?1.55:dagger?.48:1.0;part(this.weapon,steel,[great?.14:.085,.038,length],[0,0,.22+length/2]);part(this.weapon,edge,[.025,.045,length],[.045,0,.22+length/2]);part(this.weapon,brass,[.31,.07,.075],[0,0,.20]);part(this.weapon,brass,[.10,.09,.1],[0,0,-.10]);if(type==='curved')this.weapon.rotation.y=.08;}
  }
  update(dt,clock) {
    const a=this.actor;this.setWeapon(a.weapon);
    this.root.scale.setScalar(a.large?2.6:this.knightModel?.scale|| (a.type==='blackKnight'?1.24:1));
    this.root.position.set(a.x,a.y+(a.visualJump||0),a.z);this.root.rotation.y=a.angle;
    const joints=[this.body,this.spine,this.head,this.rArm,this.lArm,this.rElbow,this.lElbow,this.rLeg,this.lLeg,this.rKnee,this.lKnee];
    for(const j of joints)j.rotation.set(0,0,0);
    this.body.position.y=.95;this.body.position.z=0;this.weapon.rotation.set(-.45,0,0);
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
    if(a.state==='attack') {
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
    } else if(a.state==='roll') {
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
    if(a.state!=='roll'&&a.state!=='dead'){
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
    if(a.type==='blackKnight')poseBlackKnight(this,clock);
    const color=a.buff==='fire'?0xdc5a12:a.buff==='lightning'?0xa8d9ff:a.buff==='magic'?0x247cdb:0x000000;
    for(const m of this.weapon.children)if(m.isMesh&&m.material.metalness>.5){m.material.emissive.setHex(color);m.material.emissiveIntensity=a.buff==='none'?0:.45;}
    this.armor.emissive.setHex(a.ironTimer>0?0x191c18:a.defenseBuff>0?0x122746:0x000000);this.armor.emissiveIntensity=.25;
    if(a.state==='parried'&&a.data.counterAttacker){const caught=smooth(t/.18);this.spine.rotation.x=.20*caught;this.head.rotation.x=.18*caught;this.lArm.rotation.set(-.7,0,.5*caught);this.rArm.rotation.set(-.4,0,-.4*caught);}
    if((a.twoHand||a.state==='stance')&&a.state!=='heal'&&a.state!=='roll'&&a.state!=='dead')this.solveOffhand(a.state==='stance'?(a.twoHand?smooth(t/a.duration):1-smooth(t/a.duration)):1);
    if(a.hasShield&&!a.twoHand&&(a.guard||((a.blockRecoil||0)>0&&['idle','guard'].includes(a.state))))this.poseShieldGuard();
    if(this.knightModel)poseKnight(this,clock);
    this.tabard.rotation.x=-this.rLeg.rotation.x*.2;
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
    const target=this.weapon.localToWorld(new THREE.Vector3(0,0,.09));this.spine.worldToLocal(target);
    this.solveLeftArm(target,new THREE.Vector3(0,-.3,-1),weight);
  }
  solveLeftArm(target,poleDirection,weight=1){
    const start=this.lArm.position.clone(),delta=target.clone().sub(start);const dist=Math.min(.645,Math.max(.06,delta.length()));const dir=delta.normalize();
    const along=(.35*.35-.30*.30+dist*dist)/(2*dist),height=Math.sqrt(Math.max(0,.35*.35-along*along));
    const pole=poleDirection.clone().addScaledVector(dir,-poleDirection.dot(dir)).normalize();
    const elbow=start.clone().addScaledVector(dir,along).addScaledVector(pole,height);
    const originalArm=this.lArm.quaternion.clone(),originalElbow=this.lElbow.quaternion.clone();
    this.lArm.quaternion.setFromUnitVectors(new THREE.Vector3(0,-1,0),elbow.clone().sub(start).normalize());
    const localDir=target.clone().sub(elbow).normalize().applyQuaternion(this.lArm.quaternion.clone().invert());
    this.lElbow.quaternion.setFromUnitVectors(new THREE.Vector3(0,-1,0),localDir);
    this.lArm.quaternion.slerpQuaternions(originalArm,this.lArm.quaternion.clone(),weight);this.lElbow.quaternion.slerpQuaternions(originalElbow,this.lElbow.quaternion.clone(),weight);
  }
  dispose(){
    const geos=new Set(),mats=new Set(),textures=new Set();
    this.root.traverse(o=>{if(o.geometry&&o.geometry!==boxGeo)geos.add(o.geometry);if(o.material)for(const m of [o.material].flat()){mats.add(m);if(m.map)textures.add(m.map);}});
    for(const g of geos)g.dispose();for(const m of mats)m.dispose();for(const t of textures)t.dispose();
  }
  aimWeapon(direction){this.root.updateMatrixWorld(true);direction.applyQuaternion(this.root.getWorldQuaternion(new THREE.Quaternion()));direction.applyQuaternion(this.weapon.parent.getWorldQuaternion(new THREE.Quaternion()).invert());this.weapon.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),direction.normalize());}
}
