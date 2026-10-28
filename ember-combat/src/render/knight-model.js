import * as THREE from 'three';
import { KNIGHT_ENEMIES } from '../data/knights.js';

const metal=(color,roughness=.48,metalness=.78)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
function mesh(parent,geo,mat,pos=[0,0,0],scale=[1,1,1]){const m=new THREE.Mesh(geo,mat);m.position.set(...pos);m.scale.set(...scale);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function plate(parent,points,depth,mat,pos=[0,0,0]){const s=new THREE.Shape();points.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();return mesh(parent,new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelSize:.008,bevelThickness:.008,bevelSegments:1,steps:1}),mat,pos);}
function tube(parent,points,mat,r=.009){return mesh(parent,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),20,r,5,false),mat);}
function sphere(parent,mat,pos,scale){return mesh(parent,new THREE.SphereGeometry(1,12,8),mat,pos,scale);}
function rod(parent,from,to,r,mat,end=r){const a=new THREE.Vector3(...from),b=new THREE.Vector3(...to),v=b.clone().sub(a);const m=mesh(parent,new THREE.CylinderGeometry(end,r,v.length(),9),mat,a.clone().add(b).multiplyScalar(.5).toArray());m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());return m;}
function horn(parent,points,mat){for(let i=0;i<points.length-1;i++)rod(parent,points[i],points[i+1],.037*(1-i/(points.length-1)),mat,.037*(1-(i+1)/(points.length-1)));}
function chainMaterial(){
  // Small alternating metal links, generated locally and embedded in GLB exports.
  const size=16,data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const dx=((x+(y>=8?4:0))%8)-3.5,dy=y%8-3.5,link=Math.abs(Math.hypot(dx,dy*.8)-2.7)<.8;
    const n=(y*size+x)*4,v=link?112:64;data.set([v,v+3,v+2,255],n);
  }
  const map=new THREE.DataTexture(data,size,size);map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(14,18);map.needsUpdate=true;
  return new THREE.MeshStandardMaterial({color:0x7f8580,map,metalness:.65,roughness:.85});
}
export function buildKnight(rig){
  const spec=KNIGHT_ENEMIES[rig.actor.type];if(!spec)return;
  rig.root.traverse(o=>{if(o.isMesh)o.visible=false;});rig.weapon.clear();rig.shield.clear();rig.knightModel=spec;
  const silver=spec.family==='silver',heavy=spec.family==='heavy';
  const mats={iron:metal(silver?0xaab3ad:heavy?0x575d58:0x4c514f),edge:metal(silver?0xc5b88b:0x9b8d70,.38),dark:metal(0x151b1c,.85,.15),chain:chainMaterial(),cloth:metal(spec.family==='balder'?0x73432f:0x303b35,.98,0),blade:metal(silver?0xd9dcd1:0xa8b2af,.28),wood:metal(0x62452b,.9,0),bone:metal(0x858375,.92,0)};
  rig.armor=mats.iron;rig.knightMaterials=mats;rig.root.name=rig.actor.type;
  const width=heavy?.35:.255;
  sphere(rig.spine,mats.chain,[0,.14,-.04],[width,.32,.13]);
  if(heavy){
    sphere(rig.spine,mats.iron,[0,.17,.01],[.39,.36,.22]);
    for(let i=0;i<6;i++)tube(rig.spine,[[-.32,.08+i*.045,.14],[0,.03+i*.045,.24],[.32,.08+i*.045,.14]],mats.edge,.009);
    rod(rig.spine,[0,-.05,.24],[0,.47,.15],.013,mats.edge);
  }else{
    plate(rig.spine,[[-width,-.03],[-width-.025,.30],[-.13,.44],[.13,.44],[width+.025,.30],[width,-.03],[0,-.10]],.22,mats.iron,[0,0,-.12]);
    if(silver){
      for(let i=0;i<5;i++){
        const y=.30-i*.073,w=.24-i*.012;
        plate(rig.spine,[[-w,y+.07],[0,y-.045],[w,y+.07],[w-.01,y+.02],[0,y-.10],[-w+.01,y+.02]],.025,mats.iron,[0,0,.115+i*.005]);
        tube(rig.spine,[[-w,y+.07,.15],[0,y-.045,.17],[w,y+.07,.15]],mats.edge,.008);
      }
    }else{
      for(const s of [-1,1])tube(rig.spine,[[s*.12,.39,.13],[s*.23,.26,.14],[s*.19,.02,.14],[0,-.07,.15]],mats.edge,.010);
    }
  }
  for(let i=0;i<3;i++){
    plate(rig.body,[[-width,-.01],[-width-.025,.045],[width+.025,.045],[width,-.01],[0,-.07]],.27,mats.iron,[0,-.04-i*.06,-.15]);
    for(const s of [-1,1])sphere(rig.body,mats.edge,[s*(width-.025),-.01-i*.06,.14],[.014,.014,.010]);
  }
  const skirt=new THREE.CylinderGeometry(heavy?.30:.24,heavy?.43:.31,.48,14,1,true);
  mesh(rig.body,skirt,mats.chain,[0,-.34,-.015]);
  for(const s of [-1,1]){
    const p=plate(rig.body,[[-.12,0],[.12,0],[.15,-.28],[0,-.37],[-.14,-.27]],.055,mats.iron,[s*(heavy?.27:.19),-.14,.07]);p.rotation.y=s*.30;
    for(let i=0;i<3;i++)tube(p,[[-.10,-.04-i*.085,.07],[0,-.08-i*.085,.08],[.10,-.04-i*.085,.07]],mats.edge,.006);
  }
  if(silver)buildSilverHelm(rig,mats);else if(heavy)buildHeavyHelm(rig,mats);else buildBalderHelm(rig,mats);
  for(const [arm,elbow,hand,s] of [[rig.rArm,rig.rElbow,rig.rHand,-1],[rig.lArm,rig.lElbow,rig.lHand,1]]){
    sphere(arm,mats.chain,[0,-.15,0],[.10,.22,.10]);
    const shoulder=heavy?.275:silver?.22:.18;
    for(let i=0;i<3;i++){
      const p=mesh(arm,new THREE.SphereGeometry(1,12,7,0,Math.PI*2,0,Math.PI*.65),mats.iron,[s*i*.02,-i*.055,0],[shoulder,.14,shoulder]);p.rotation.z=-s*.18;
      tube(arm,[[-shoulder*.8,-i*.055,.10],[0,.06-i*.055,shoulder],[shoulder*.8,-i*.055,.10]],mats.edge,.008);
    }
    if(silver)plate(arm,[[-.18,.04],[0,.15],[.22,.03],[.24,-.13],[0,-.075]],.10,mats.iron,[s*.03,0,-.04]);
    sphere(elbow,mats.iron,[0,0,.02],[.13,.10,.13]);
    mesh(elbow,new THREE.CylinderGeometry(.088,.065,.27,10),mats.iron,[0,-.14,0]);
    for(let i=0;i<5;i++)tube(elbow,[[-.067,-.04-i*.043,.06],[0,-.06-i*.043,.09],[.067,-.04-i*.043,.06]],mats.edge,.006);
    sphere(hand,mats.iron,[0,-.025,.02],[.079,.085,.096]);
    for(let i=0;i<3;i++)mesh(hand,new THREE.TorusGeometry(.058,.009,4,8),mats.edge,[0,-.01-i*.023,.04]).rotation.x=Math.PI/2;
  }
  for(const [leg,knee] of [[rig.rLeg,rig.rKnee],[rig.lLeg,rig.lKnee]]){
    mesh(leg,new THREE.CylinderGeometry(.105,.08,.32,10),mats.chain,[0,-.17,0]);
    plate(leg,[[-.11,-.02],[.11,-.02],[.085,-.29],[0,-.34],[-.085,-.29]],.07,mats.iron,[0,0,.045]);
    sphere(knee,mats.iron,[0,0,.035],[.125,.11,.14]);
    plate(knee,[[-.09,-.02],[.09,-.02],[.07,-.28],[0,-.34],[-.07,-.28]],.09,mats.iron,[0,-.025,.03]);
    tube(knee,[[0,-.025,.14],[0,-.29,.135]],mats.edge,.009);
    mesh(knee,new THREE.BoxGeometry(.18,.11,.32),mats.iron,[0,-.35,.07]);
    sphere(knee,mats.iron,[0,-.35,.22],[.092,.065,.15]);
  }
  if(spec.family==='balder'){
    rig.cape=new THREE.Group();rig.spine.add(rig.cape);rig.cape.position.set(0,.37,-.20);
    plate(rig.cape,[[-.27,0],[.27,0],[.33,-.61],[.38,-1.20],[.26,-1.13],[.18,-1.34],[.07,-1.17],[-.03,-1.31],[-.12,-1.15],[-.24,-1.28],[-.35,-1.13],[-.30,-.61]],.018,mats.cloth);
    for(const x of [-.21,-.09,.06,.20])tube(rig.cape,[[x,0,-.01],[x*1.3,-.55,-.035],[x*1.5,-1.15,-.01]],mats.dark,.008);
    mesh(rig.spine,new THREE.TorusGeometry(.20,.045,6,16),mats.cloth,[0,.46,0],[1,1,.8]).rotation.x=Math.PI/2;
  }
  buildShield(rig,mats);
  rig.knightMelee=new THREE.Group();rig.weapon.add(rig.knightMelee);buildWeapon(rig.knightMelee,spec,rig.actor.type,mats);
  if(spec.ranged){rig.knightRanged=new THREE.Group();rig.weapon.add(rig.knightRanged);buildRanged(rig,mats,rig.actor.type==='silverGreatbow');}
  for(const key of ['body','spine','head','rArm','lArm','rElbow','lElbow','rHand','lHand','rLeg','lLeg','rKnee','lKnee','weapon','shield','cape','knightMelee','knightRanged','bowArrow'])if(rig[key])rig[key].name=`${rig.actor.type}_${key}`;
}
function buildBalderHelm(r,m){
  sphere(r.head,m.bone,[0,.055,.02],[.12,.18,.12]);
  for(const s of [-1,1])sphere(r.head,m.dark,[s*.052,.075,.125],[.035,.027,.014]);
  plate(r.head,[[-.02,.05],[.02,.05],[.015,-.015],[-.015,-.015]],.012,m.dark,[0,0,.132]);
  sphere(r.head,m.dark,[0,-.07,.125],[.066,.037,.02]);
  for(let i=0;i<6;i++)mesh(r.head,new THREE.BoxGeometry(.012,.023,.017),m.bone,[-.042+i*.017,-.067,.145]);
  const cap=mesh(r.head,new THREE.SphereGeometry(.18,12,9,0,Math.PI*2,0,Math.PI*.45),m.iron,[0,.11,-.025],[.91,1.25,1]);cap.rotation.x=-.16;
  mesh(r.head,new THREE.SphereGeometry(.18,12,8,Math.PI,Math.PI,Math.PI*.40,Math.PI*.48),m.iron,[0,.11,-.025],[.91,1.25,1]);
  for(const s of [-1,1])plate(r.head,[[-.045,.14],[.045,.14],[.037,-.13],[0,-.18],[-.04,-.10]],.065,m.iron,[s*.13,.005,0]);
  tube(r.head,[[-.145,.16,.12],[0,.20,.15],[.145,.16,.12]],m.edge,.014);
  plate(r.head,[[-.045,.15],[0,.31],[.045,.15]],.15,m.iron,[0,.10,-.12]);
}
function buildHeavyHelm(r,m){
  mesh(r.head,new THREE.LatheGeometry([new THREE.Vector2(.14,-.14),new THREE.Vector2(.19,-.04),new THREE.Vector2(.19,.18),new THREE.Vector2(.13,.29),new THREE.Vector2(0,.34)],12),m.iron,[0,.02,0]);
  plate(r.head,[[-.16,.20],[.16,.20],[.14,-.08],[0,-.18],[-.14,-.08]],.05,m.iron,[0,0,.13]);
  plate(r.head,[[-.145,.11],[.145,.11],[.13,.073],[-.13,.073]],.01,m.dark,[0,0,.191]);
  rod(r.head,[0,-.13,.20],[0,.26,.17],.014,m.edge);
  for(const s of [-1,1])for(let i=0;i<3;i++)sphere(r.head,m.dark,[s*(.05+i*.03),-.02,.193],[.008,.013,.005]);
}
function buildSilverHelm(r,m){
  mesh(r.head,new THREE.LatheGeometry([new THREE.Vector2(.085,-.20),new THREE.Vector2(.145,-.10),new THREE.Vector2(.16,.14),new THREE.Vector2(.12,.29),new THREE.Vector2(0,.34)],14),m.iron,[0,.02,0]);
  sphere(r.head,m.dark,[0,.065,.132],[.108,.212,.035]);
  sphere(r.head,m.iron,[0,.065,.158],[.084,.187,.023]);
  tube(r.head,[[0,-.14,.15],[-.106,-.04,.15],[-.105,.17,.15],[0,.29,.12],[.105,.17,.15],[.106,-.04,.15],[0,-.14,.15]],m.edge,.009);
  for(const s of [-1,1]){
    horn(r.head,[[s*.12,.22,-.015],[s*.22,.42,.015],[s*.23,.68,.05],[s*.18,.85,.09]],m.iron);
    tube(r.head,[[s*.11,-.11,.11],[s*.15,-.26,.06],[s*.09,-.32,.15]],m.edge,.012);
  }
}
function buildShield(r,m){
  const spec=r.knightModel,type=r.actor.type;
  if(type==='balderRapier'){
    const disk=mesh(r.shield,new THREE.CylinderGeometry(.235,.235,.055,24),m.iron);disk.rotation.x=Math.PI/2;
    mesh(r.shield,new THREE.TorusGeometry(.218,.018,5,24),m.edge,[0,0,.04]);sphere(r.shield,m.edge,[0,0,.065],[.072,.072,.055]);return;
  }
  const heavy=spec.family==='heavy',silver=spec.family==='silver';
  const outline=heavy?[[-.39,.68],[.39,.68],[.37,-.65],[.26,-.78],[-.26,-.78],[-.37,-.65]]:silver?[[-.33,.50],[0,.58],[.33,.50],[.29,-.23],[0,-.66],[-.29,-.23]]:[[-.29,.42],[.29,.42],[.27,-.30],[0,-.61],[-.27,-.30]];
  plate(r.shield,outline,.06,m.edge);plate(r.shield,outline.map(([x,y])=>[x*.91,y*.93]),.032,m.iron,[0,0,.07]);
  tube(r.shield,[[0,heavy?.62:.47,.12],[0,0,.17],[0,heavy?-.70:-.55,.12]],m.edge,.014);
  for(const s of [-1,1]){
    tube(r.shield,[[0,-.36,.135],[s*.20,-.09,.14],[s*.23,.30,.13],[s*.12,.40,.13],[s*.08,.20,.14],[s*.18,.07,.14],[0,-.08,.16]],m.edge,.010);
    for(const y of [-.25,0,.28])sphere(r.shield,m.edge,[s*(heavy?.32:.25),y,.115],[.014,.014,.011]);
    if(heavy)tube(r.shield,[[0,.30,.15],[s*.13,.47,.13],[s*.31,.49,.12],[s*.21,.37,.13],[0,.23,.16]],m.edge,.022);
  }
}
function buildWeapon(parent,spec,type,m){
  const heavy=spec.family==='heavy',spear=type==='silverSpear',rapier=type==='balderRapier';
  if(type==='heavyMace'){
    rod(parent,[0,0,-.12],[0,0,1.10],.037,m.wood);rod(parent,[0,0,.12],[0,0,1.16],.045,m.iron);
    rod(parent,[0,0,.81],[0,0,1.29],.060,m.iron);
    for(let i=0;i<6;i++){
      const radial=new THREE.Group();parent.add(radial);radial.rotation.z=i*Math.PI/3;
      const fin=plate(radial,[[.03,0],[.13,.07],[.20,.18],[.17,.32],[.08,.43],[.03,.46]],.035,m.iron);fin.rotation.x=Math.PI/2;fin.position.z=.81;
    }sphere(parent,m.edge,[0,0,1.26],[.08,.08,.08]);return;
  }
  if(spear){
    rod(parent,[0,0,-.60],[0,0,2.14],.025,m.dark);rod(parent,[0,0,1.90],[0,0,2.16],.040,m.edge);
    const tip=plate(parent,[[-.06,0],[-.11,.18],[-.045,.37],[0,.72],[.045,.37],[.11,.18],[.06,0]],.024,m.blade);tip.rotation.x=Math.PI/2;tip.position.z=2.05;
    for(const s of [-1,1])tube(parent,[[0,0,2.12],[s*.20,0,2.20],[s*.26,0,2.42]],m.edge,.020);return;
  }
  const length=heavy?1.60:rapier?1.18:spec.family==='silver'?1.28:1.20,width=heavy?.11:rapier?.021:.048;
  rod(parent,[0,0,-.13],[0,0,.20],.030,m.dark);
  const blade=plate(parent,[[-width,0],[width,0],[width*.8,length*.85],[0,length],[-width*.8,length*.85]],rapier?.014:.026,m.blade,[0,0,.23]);blade.rotation.x=Math.PI/2;
  if(rapier){const cup=mesh(parent,new THREE.SphereGeometry(.11,12,7,0,Math.PI*2,0,Math.PI*.55),m.edge,[0,0,.17],[1,.5,1]);cup.rotation.x=Math.PI/2;}
  rod(parent,[-(heavy?.23:.16),0,.20],[(heavy?.23:.16),0,.20],.022,m.edge);
  sphere(parent,m.edge,[0,0,-.16],[.052,.052,.07]);
  tube(parent,[[0,-.02,.29],[0,-.02,.23+length*.85]],m.edge,.005);
}
function buildRanged(r,m,great){
  const g=r.knightRanged;
  if(!great){
    mesh(g,new THREE.BoxGeometry(.105,.10,.65),m.wood,[0,0,.20]);rod(g,[-.48,0,.38],[.48,0,.38],.028,m.iron);
    tube(g,[[-.48,0,.38],[0,0,-.07],[.48,0,.38]],m.dark,.008);r.crossbowBolt=rod(g,[0,.06,-.04],[0,.06,.76],.011,m.blade);
    mesh(g,new THREE.BoxGeometry(.04,.10,.09),m.iron,[0,-.08,.07]);return;
  }
  for(const s of [-1,1]){
    tube(g,[[0,0,.04],[s*.05,s*.46,.13],[s*.10,s*.95,.18],[s*.02,s*1.35,.06]],m.iron,.055);
    tube(g,[[0,0,.09],[s*.15,s*.43,.18],[s*.26,s*.80,.22],[s*.10,s*1.08,.15]],m.edge,.025);
    const panel=plate(g,[[-.08,.26],[.08,.26],[.20,.90],[.02,1.10],[-.14,.94]],.028,m.iron,[0,0,.10]);panel.scale.y=s;
    for(let i=0;i<4;i++)tube(g,[[-.05,s*(.36+i*.12),.145],[.06,s*(.40+i*.12),.15],[.13,s*(.52+i*.12),.145]],m.edge,.008);
  }
  r.bowString=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0,1.35,.06),new THREE.Vector3(0,0,-.02),new THREE.Vector3(0,-1.35,.06)]),new THREE.LineBasicMaterial({color:0xbfb5a0}));g.add(r.bowString);
  r.bowArrow=new THREE.Group();g.add(r.bowArrow);rod(r.bowArrow,[0,0,-.35],[0,0,1.35],.016,m.wood);
  const arrowTip=mesh(r.bowArrow,new THREE.ConeGeometry(.055,.23,4),m.blade,[0,0,1.46]);arrowTip.rotation.x=Math.PI/2;
  for(const s of [-1,1])mesh(r.bowArrow,new THREE.BoxGeometry(.11,.012,.22),m.dark,[s*.035,0,-.22]);
}
