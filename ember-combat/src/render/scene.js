import * as THREE from 'three';
import { Rig } from './rig.js';
import { Effects } from './effects.js';
import { CombatCamera } from './camera.js';
import {attackFrame,attackSweep} from '../combat/attack-motion.js';
export class Scene {
  constructor(canvas){
    this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.8));this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.12;
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color(0x202827);this.scene.fog=new THREE.FogExp2(0x202827,.027);
    this.camera=new THREE.PerspectiveCamera(48,1,.1,90);this.cameraRig=new CombatCamera(this.camera);this.shake=0;
    this.scene.add(new THREE.HemisphereLight(0xc1c9c4,0x4b4439,2));
    this.inspectionLight=new THREE.DirectionalLight(0xdce6f3,3.0);this.inspectionLight.visible=false;this.scene.add(this.inspectionLight);this.scene.add(this.inspectionLight.target);
    const sun=new THREE.DirectionalLight(0xffd5a0,3.1);sun.position.set(-8,15,8);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-16;sun.shadow.camera.right=16;sun.shadow.camera.top=16;sun.shadow.camera.bottom=-16;sun.shadow.normalBias=.035;this.scene.add(sun);
    this.rigs=[];this.fx=new Effects(this.scene);this.makeArena();this.resize();addEventListener('resize',()=>this.resize());
    this.projectileMeshes=new Map();
    this.attackDebug=new THREE.Group();this.scene.add(this.attackDebug);
  }
  makeArena(){
    const floor=new THREE.MeshStandardMaterial({color:0x65685d,roughness:1,flatShading:true});
    const stone=new THREE.MeshStandardMaterial({color:0x565b52,roughness:.95,flatShading:true});
    const ground=new THREE.Mesh(new THREE.BoxGeometry(25,.5,25),floor);ground.position.y=-.27;ground.receiveShadow=true;this.scene.add(ground);
    // A single courtyard with perimeter walls and a small ramp for plunge practice.
    const lines=new THREE.GridHelper(24,24,0x474d45,0x565b52);lines.position.y=.003;lines.material.transparent=true;lines.material.opacity=.5;this.scene.add(lines);
    const block=(x,y,z,w,h,d,material=stone)=>{const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;this.scene.add(m);return m;};
    for(const z of [-12.5,12.5]){block(0,.45,z,26,.9,.55);for(let x=-12;x<=12;x+=3)block(x,1,z,.8,1.8,.8);}
    for(const x of [-12.5,12.5]){block(x,.45,0,.55,.9,25);for(let z=-9;z<=9;z+=3)block(x,1,z,.8,1.8,.8);}
    block(-9.4,1.17,-7.5,4.7,2.4,9);
    const ramp=new THREE.Mesh(new THREE.BoxGeometry(4.7,.12,6.47),stone);ramp.rotation.x=Math.atan(.4);ramp.position.set(-9.4,1.2,0);ramp.receiveShadow=true;this.scene.add(ramp);
    // Distant silhouettes are deliberately simple geometry.
    for(const [x,z,h] of [[-21,-16,12],[-14,-23,16],[0,-25,10],[16,-20,19],[23,-12,13]]){
      block(x,h/2-1,z,5,h,5,new THREE.MeshStandardMaterial({color:0x303c37,roughness:1}));
    }
    this.fire=new THREE.Group();this.fire.position.set(8,.04,6);this.scene.add(this.fire);
    const sword=new THREE.Mesh(new THREE.BoxGeometry(.08,1.05,.045),new THREE.MeshStandardMaterial({color:0x9f9a85,metalness:.7,roughness:.4}));sword.position.y=.5;sword.rotation.z=-.18;this.fire.add(sword);
    const coals=new THREE.Mesh(new THREE.IcosahedronGeometry(.32,0),new THREE.MeshStandardMaterial({color:0x7d3016,emissive:0xe25c1c,emissiveIntensity:1.4}));coals.scale.y=.35;this.fire.add(coals);
    this.fireLight=new THREE.PointLight(0xff883b,8,6);this.fireLight.position.set(8,.7,6);this.scene.add(this.fireLight);
    this.emberGeo=new THREE.BufferGeometry();const pos=new Float32Array(90*3);for(let i=0;i<90;i++){pos[i*3]=8+(Math.random()-.5)*1.2;pos[i*3+1]=Math.random()*2;pos[i*3+2]=6+(Math.random()-.5)*1.2;}this.emberGeo.setAttribute('position',new THREE.BufferAttribute(pos,3));this.embers=new THREE.Points(this.emberGeo,new THREE.PointsMaterial({color:0xff9c46,size:.035,transparent:true,opacity:.7,depthWrite:false}));this.scene.add(this.embers);
  }
  get yaw(){return this.cameraRig.yaw;}
  bind(world){this.world=world;for(const r of this.rigs){this.scene.remove(r.root);r.dispose();}this.rigs=[world.player,...world.enemies].map(a=>{const r=new Rig(a);this.scene.add(r.root);return r;});this.clearProjectiles();this.fx.clear();this.cameraRig.reset(world);this.shake=0;}
  clearProjectiles(){for(const m of this.projectileMeshes.values()){this.scene.remove(m);m.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});}this.projectileMeshes.clear();}
  updateProjectiles(){
    const current=new Set();for(const b of this.world.projectiles){current.add(b.id);let group=this.projectileMeshes.get(b.id);
      if(!group){group=new THREE.Group();const material=new THREE.MeshStandardMaterial({color:b.kind==='greatArrow'?0xbaa773:0x8f7960,metalness:.45,roughness:.5});
        const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.014,.014,b.length,6),material);shaft.rotation.x=Math.PI/2;shaft.position.z=-b.length/2;group.add(shaft);
        const tip=new THREE.Mesh(new THREE.ConeGeometry(b.kind==='greatArrow'?.065:.032,.16,4),material);tip.rotation.x=Math.PI/2;group.add(tip);
        this.scene.add(group);this.projectileMeshes.set(b.id,group);}
      group.position.set(b.x,b.y,b.z);group.rotation.y=b.angle;
    }
    for(const [id,m] of this.projectileMeshes)if(!current.has(id)){this.scene.remove(m);m.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});this.projectileMeshes.delete(id);}
  }
  updateAttackDebug(){
    for(const child of [...this.attackDebug.children]){child.geometry.dispose();child.material.dispose();this.attackDebug.remove(child);}
    if(!this.world.showAttackCollision)return;
    for(const a of [this.world.player,...this.world.enemies])if(a.state==='attack'){
      const d=attackFrame(a.data,a.time);if(d.projectile||d.parryStance||d.switchToMelee)continue;
      const active=a.time>=d.windup&&a.time<d.windup+d.active,arc=d.motion==='slash'?attackSweep(d,a.time):0,width=d.motion==='slash'?.60:d.motion==='shieldBash'?.65:.30;
      const points=[new THREE.Vector3(a.x,a.y+.06,a.z)];
      for(let i=0;i<=24;i++){const angle=a.angle+arc-width+width*2*i/24;points.push(new THREE.Vector3(a.x+Math.sin(angle)*(d.range+.25),a.y+.06,a.z+Math.cos(angle)*(d.range+.25)));}
      points.push(points[0]);this.attackDebug.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:active?0xff9830:0x747e85})));
    }
  }
  resize(){const w=innerWidth,h=innerHeight;this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();}
  event(e){this.fx.event(e);if(e.type==='hit'&&e.stagger)this.shake=e.critical?.16:.06;if(e.type==='block')this.shake=.045;if(e.type==='parry'||e.type==='plungeLand')this.shake=.13;}
  update(dt,clock,input,title=false){
    const w=this.world,p=w.player;
    if(w.equipmentFault)return;
    const known=new Set(this.rigs.map(r=>r.actor.id));
    for(const a of w.enemies)if(!known.has(a.id)){const r=new Rig(a);this.scene.add(r.root);this.rigs.push(r);}
    const drill=w.enemyDrill||w.knightDrill,preview=drill?.mode==='preview';
    this.updateProjectiles();
    this.updateAttackDebug();
    this.inspectionLight.visible=preview;
    for(const r of this.rigs){r.root.visible=!(preview&&r.actor.player);try{r.update(dt,clock);}catch(error){w.stopForEquipmentError(error);throw error;}}
    this.shake=Math.max(0,this.shake-dt*.6);
    if(preview){
      const enemy=w.enemies[0],yaw=drill.view||0,range=drill.distance||8.7;
      this.camera.position.set(enemy.x+Math.sin(yaw)*range,enemy.y+2.8,enemy.z+Math.cos(yaw)*range);
      this.camera.lookAt(enemy.x,enemy.y+(drill.height||1.85),enemy.z);
      this.inspectionLight.position.copy(this.camera.position).add(new THREE.Vector3(-2,3,0));this.inspectionLight.target.position.set(enemy.x,1.3,enemy.z);
    }else this.cameraRig.update(dt,clock,w,input,title,this.shake);
    this.fx.update(dt);this.fireLight.intensity=7+Math.sin(clock*11)*1.5;
    if(clock>(this.statusFxAt||0)){this.statusFxAt=clock+.15;for(const a of [p,...w.enemies]){if(a.poison>0||a.toxic>0)this.fx.burst(a.x,a.y+.5,a.z,a.toxic>0?0x65546c:0x688d30,2,.5,.055,.9,-.5);if(a.buff!=='none')this.fx.burst(a.x,a.y+1,a.z,a.buff==='fire'?0xe28b27:a.buff==='magic'?0x4184d9:0xbee6ff,1,.5,.02,.35,-.5);}}
    const pos=this.emberGeo.attributes.position;for(let i=0;i<pos.count;i++){pos.array[i*3+1]+=dt*(.18+i%4*.1);if(pos.array[i*3+1]>2.2)pos.array[i*3+1]=0;}pos.needsUpdate=true;
    const stage=w.enemyDrill?.mode==='preview'?document.getElementById('enemy-stage')?.getBoundingClientRect():null;
    this.renderer.setScissorTest(false);this.renderer.setViewport(0,0,innerWidth,innerHeight);this.renderer.clear();
    if(stage?.width>0&&stage?.height>0){this.renderer.setViewport(stage.left,innerHeight-stage.bottom,stage.width,stage.height);this.renderer.setScissor(stage.left,innerHeight-stage.bottom,stage.width,stage.height);this.renderer.setScissorTest(true);this.camera.aspect=stage.width/stage.height;}
    else this.camera.aspect=innerWidth/innerHeight;
    this.camera.updateProjectionMatrix();this.renderer.render(this.scene,this.camera);this.renderer.setScissorTest(false);
  }
  project(actor,height=1.25){const v=new THREE.Vector3(actor.x,actor.y+height,actor.z).project(this.camera);return {x:(v.x*.5+.5)*innerWidth,y:(-v.y*.5+.5)*innerHeight,visible:v.z<1&&v.z>-1};}
}
