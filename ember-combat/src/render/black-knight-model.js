import * as THREE from 'three';

const material=(color,metalness=.8,roughness=.53)=>new THREE.MeshStandardMaterial({color,metalness,roughness});
function mesh(parent,geometry,mat,position=[0,0,0],scale=[1,1,1]){
  const m=new THREE.Mesh(geometry,mat);m.position.set(...position);m.scale.set(...scale);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
}
function plate(parent,points,depth,mat,position=[0,0,0],bevel=.012){
  const shape=new THREE.Shape();points.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));shape.closePath();
  return mesh(parent,new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:bevel,bevelThickness:bevel}),mat,position);
}
function line(parent,points,mat,radius=.009){
  return mesh(parent,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),16,radius,5,false),mat);
}
function horn(parent,points,mat){
  for(let i=0;i<points.length-1;i++){
    const from=new THREE.Vector3(...points[i]),to=new THREE.Vector3(...points[i+1]),delta=to.clone().sub(from);
    const m=mesh(parent,new THREE.CylinderGeometry(i===points.length-2?.001:.035*(1-(i+1)/(points.length-1)),.035*(1-i/(points.length-1)),delta.length(),7),mat,from.clone().add(to).multiplyScalar(.5).toArray());
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
  }
}
export function buildBlackKnight(rig){
  // Keep the existing articulated skeleton and replace all visible armor surfaces.
  rig.root.traverse(o=>{if(o.isMesh)o.visible=false;});
  const iron=material(0x343b40,.67,.48),rim=material(0x7b6850,.76,.45),black=material(0x080b0e,.35,.8),chain=material(0x363b3c,.65,.85);
  rig.armor=iron;rig.root.name='BlackKnight';rig.blackKnightMaterials={iron,rim,black,chain};
  const chest=[[-.25,-.04],[-.29,.30],[-.18,.45],[.18,.45],[.29,.30],[.25,-.04],[0,-.11]];
  plate(rig.spine,chest,.22,iron,[0,0,-.13]);
  for(const sign of [-1,1]){
    line(rig.spine,[[0,.43,.115],[sign*.20,.32,.125],[sign*.25,.08,.12],[sign*.12,-.05,.13]],rim,.013);
    line(rig.spine,[[0,.32,.13],[sign*.17,.21,.14],[sign*.20,.10,.14]],rim,.006);
    // Three articulated waist lames and split fluted tassets.
    for(let i=0;i<3;i++)plate(rig.body,[[-.24,-.035],[-.27,.035],[.27,.035],[.24,-.035],[0,-.07]],.24,iron,[0,.03-i*.065,-.13]);
    const tasset=plate(rig.body,[[-.125,0],[.125,0],[.15,-.28],[0,-.34],[-.15,-.28]],.055,iron,[sign*.19,-.11,.02]);tasset.rotation.y=sign*.32;
    for(const x of [-.08,0,.08])line(tasset,[[x,-.04,.07],[x*.9,-.24,.07]],rim,.006);
  }
  // Tall closed helm, narrow visor, pointed face, swept crown horns.
  mesh(rig.head,new THREE.LatheGeometry([new THREE.Vector2(.13,-.13),new THREE.Vector2(.17,.03),new THREE.Vector2(.15,.23),new THREE.Vector2(.07,.34),new THREE.Vector2(0,.38)],10),iron,[0,.04,0]);
  plate(rig.head,[[-.13,.17],[0,.23],[.13,.17],[.10,-.06],[0,-.20],[-.10,-.06]],.045,iron,[0,.01,.105]);
  plate(rig.head,[[-.125,.10],[.125,.10],[.105,.076],[-.105,.076]],.008,black,[0,.04,.164],.001);
  line(rig.head,[[0,.30,.10],[0,.17,.18],[0,-.16,.17]],rim,.010);
  for(const s of [-1,1]){
    horn(rig.head,[[s*.12,.22,-.02],[s*.23,.34,-.02],[s*.28,.49,.01],[s*.27,.66,.08]],iron);
    line(rig.head,[[s*.10,-.04,.15],[s*.07,-.12,.17]],rim,.006);
  }
  for(const [arm,elbow,hand,sign] of [[rig.rArm,rig.rElbow,rig.rHand,-1],[rig.lArm,rig.lElbow,rig.lHand,1]]){
    mesh(arm,new THREE.SphereGeometry(.17,10,7),chain,[0,-.12,0],[.75,1.2,.8]);
    for(let i=0;i<3;i++){
      const shoulder=mesh(arm,new THREE.SphereGeometry(1,10,6,0,Math.PI*2,0,Math.PI*.65),iron,[sign*i*.015,-i*.055,0],[.225+i*.008,.14,.23]);shoulder.rotation.z=-sign*.2;
      line(arm,[[-.17,-i*.055,.14],[0,.06-i*.055,.22],[.17,-i*.055,.14]],rim,.008);
    }
    mesh(elbow,new THREE.SphereGeometry(.12,8,6),iron,[sign*.02,-.01,0],[1.2,.8,1]);
    mesh(elbow,new THREE.CylinderGeometry(.085,.065,.26,8),iron,[0,-.15,0]);
    line(elbow,[[sign*.065,-.03,.06],[sign*.055,-.25,.055]],rim,.009);
    mesh(hand,new THREE.SphereGeometry(.087,8,6),iron,[0,-.01,.025],[1,1,1.25]);
    for(let i=0;i<3;i++)mesh(hand,new THREE.TorusGeometry(.065,.009,4,8),rim,[0,-.02+i*.025,.02]).rotation.x=Math.PI/2;
  }
  for(const [leg,knee,sign] of [[rig.rLeg,rig.rKnee,-1],[rig.lLeg,rig.lKnee,1]]){
    mesh(leg,new THREE.CylinderGeometry(.10,.08,.32,8),chain,[0,-.18,0]);
    plate(leg,[[-.10,-.02],[.10,-.02],[.08,-.31],[0,-.36],[-.08,-.31]],.06,iron,[0,0,.07]);
    mesh(knee,new THREE.SphereGeometry(.12,8,6),iron,[0,0,.04],[1,.9,1.3]);
    plate(knee,[[-.08,-.02],[.08,-.02],[.075,-.30],[0,-.34],[-.075,-.30]],.09,iron,[0,-.03,.025]);
    line(knee,[[0,-.03,.13],[0,-.29,.13]],rim,.01);
    mesh(knee,new THREE.BoxGeometry(.18,.12,.32),iron,[0,-.35,.07]);
    plate(knee,[[-.095,.04],[0,.09],[.095,.04],[.075,-.035],[-.075,-.035]],.13,iron,[0,-.35,.20]);
  }
  rig.shield.clear();
  const outline=[[-.34,.45],[0,.53],[.34,.45],[.30,-.17],[0,-.63],[-.30,-.17]];
  plate(rig.shield,outline,.065,rim,[0,0,0]);
  plate(rig.shield,outline.map(([x,y])=>[x*.91,y*.92]),.034,iron,[0,0,.075]);
  line(rig.shield,[[0,.44,.125],[0,0,.17],[0,-.53,.125]],rim,.015);
  for(const s of [-1,1]){
    line(rig.shield,[[0,-.37,.13],[s*.20,-.12,.13],[s*.22,.27,.13],[s*.10,.35,.13],[s*.07,.17,.14],[s*.18,.04,.14],[0,-.09,.17]],rim,.010);
    for(const y of [.35,.05,-.17])mesh(rig.shield,new THREE.SphereGeometry(.015,6,4),rim,[s*(y<0?.17:.26),y,.12]);
  }
  buildBlackKnightSword(rig);
  // Named nodes also allow the procedural animation to be exported as glTF clips.
  for(const key of ['body','spine','head','rArm','lArm','rElbow','lElbow','rHand','lHand','rLeg','lLeg','rKnee','lKnee','weapon','shield'])rig[key].name=`BlackKnight_${key}`;
}
function buildBlackKnightSword(rig){
  const {iron,rim,black}=rig.blackKnightMaterials;rig.weapon.clear();
  const blade=plate(rig.weapon,[[-.085,0],[.085,0],[.105,1.35],[.065,1.65],[0,1.91],[-.065,1.65],[-.105,1.35]],.035,material(0x697076,.9,.38),[0,0,.25],.006);
  blade.rotation.x=Math.PI/2;
  line(rig.weapon,[[0,-.02,.28],[0,-.02,1.80],[0,-.02,2.12]],rim,.009);
  mesh(rig.weapon,new THREE.CylinderGeometry(.033,.033,.34,8),black,[0,0,.03]).rotation.x=Math.PI/2;
  for(let i=0;i<7;i++)mesh(rig.weapon,new THREE.TorusGeometry(.034,.005,4,8),rim,[0,0,-.10+i*.04]);
  const guard=mesh(rig.weapon,new THREE.BoxGeometry(.38,.065,.06),iron,[0,0,.22]);guard.rotation.y=.05;
  for(const s of [-1,1])horn(rig.weapon,[[s*.10,0,.22],[s*.23,0,.20],[s*.29,0,.14]],rim);
  mesh(rig.weapon,new THREE.IcosahedronGeometry(.065,0),rim,[0,0,-.18],[1,1,1.4]);
}
