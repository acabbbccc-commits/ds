import * as THREE from 'three';
export class Effects {
  constructor(scene){this.scene=scene;this.particles=[];this.marks=[];this.rings=[];this.geo=new THREE.BoxGeometry(1,1,1);}
  burst(x,y,z,color,count,speed=2,size=.035,life=.45,gravity=8){
    for(let i=0;i<count;i++){const m=new THREE.Mesh(this.geo,new THREE.MeshBasicMaterial({color,transparent:true,opacity:.9}));m.position.set(x,y,z);m.scale.set(size*(.5+Math.random()),size*(.5+Math.random()),size*(.5+Math.random()));m.rotation.set(Math.random()*6,Math.random()*6,0);this.scene.add(m);this.particles.push({m,v:new THREE.Vector3((Math.random()-.5)*speed,(Math.random()*.8+.2)*speed,(Math.random()-.5)*speed),life:life*(.5+Math.random()*.5),max:life,gravity});}
  }
  dust(e,count=9){this.burst(e.x,e.y+.08,e.z,0x827968,count,1.4,.12,.65,1);}
  ring(e){const mesh=new THREE.Mesh(new THREE.RingGeometry(.4,.46,32),new THREE.MeshBasicMaterial({color:0xb0a287,transparent:true,opacity:.45,side:THREE.DoubleSide}));mesh.rotation.x=-Math.PI/2;mesh.position.set(e.x,e.y+.03,e.z);this.scene.add(mesh);this.rings.push({mesh,t:0});}
  event(e){
    if(e.type==='hit'||e.type==='bleed'){
      this.burst(e.x,e.y+1.1,e.z,0x7b1f13,e.critical?44:15,e.critical?4:2.5,.045,.6);
      if(!e.critical)this.burst(e.x,e.y+1.15,e.z,0xf2ca79,5,2,.021,.18);
      const m=new THREE.Mesh(new THREE.CircleGeometry(.15+Math.random()*.15,7),new THREE.MeshBasicMaterial({color:0x3a211b,transparent:true,opacity:.65,depthWrite:false}));m.rotation.x=-Math.PI/2;m.position.set(e.x,e.y+.015+Math.random()*.003,e.z);this.scene.add(m);this.marks.push(m);if(this.marks.length>35){const old=this.marks.shift();this.scene.remove(old);old.geometry.dispose();old.material.dispose();}
    } else if(['block','parry','guardbreak'].includes(e.type)){this.burst(e.x,e.y+1.2,e.z,0xffd393,e.type==='parry'?42:23,4,.03,e.type==='parry'?.7:.3);this.dust(e,5);if(e.chip>0)this.burst(e.x,e.y+1,e.z,0x7b1f13,5,1,.025,.35);}
    else if(e.type==='roll'||e.type==='land'){this.dust(e,e.weight==='heavy'?22:e.weight==='light'?5:10);}
    else if(e.type==='plungeLand'){this.dust(e,45);this.ring(e);}
    else if(e.type==='heal')this.burst(e.x,e.y+.8,e.z,0xe5a94b,30,.7,.035,1.2,-.8);
    else if(e.type==='itemUsed')this.burst(e.x,e.y+1,e.z,e.item==='blossom'?0x9bb95b:e.item==='fire'?0xe6973a:e.item==='ironflesh'?0xa4a699:0x73a9cb,20,.8,.03,.7,-.5);
    else if(e.type==='element')this.burst(e.x,e.y+1,e.z,e.element==='fire'?0xf59435:e.element==='magic'?0x5ca2ff:0xc4efff,22,2,.04,.5,1);
    else if(e.type==='death')this.dust(e,10);
    else if(e.type==='curse')this.burst(e.x,e.y+.8,e.z,0x657278,44,1.2,.18,2.5,.2);
  }
  update(dt){for(let i=this.particles.length-1;i>=0;i--){const p=this.particles[i];p.life-=dt;if(p.life<=0){this.scene.remove(p.m);p.m.material.dispose();this.particles.splice(i,1);continue;}p.v.y-=p.gravity*dt;p.m.position.addScaledVector(p.v,dt);p.m.material.opacity=Math.max(0,p.life/p.max);p.m.rotation.x+=dt*3;}
    for(let i=this.rings.length-1;i>=0;i--){const r=this.rings[i];r.t+=dt;r.mesh.scale.setScalar(1+r.t*7);r.mesh.material.opacity=.5*(1-r.t/.6);if(r.t>.6){this.scene.remove(r.mesh);r.mesh.geometry.dispose();r.mesh.material.dispose();this.rings.splice(i,1);}}
  }
  clear(){for(const p of this.particles){this.scene.remove(p.m);p.m.material.dispose();}for(const m of this.marks){this.scene.remove(m);m.geometry.dispose();m.material.dispose();}for(const r of this.rings){this.scene.remove(r.mesh);r.mesh.geometry.dispose();r.mesh.material.dispose();}this.particles=[];this.marks=[];this.rings=[];}
}
