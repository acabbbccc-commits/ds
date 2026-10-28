import * as THREE from 'three';
import { Rig } from '../render/rig.js';
import { actor } from '../combat/world.js';

export class ArmorPreview {
  constructor(canvas){this.canvas=canvas;}
  show(armorSet){
    if(!this.renderer){
      this.renderer=new THREE.WebGLRenderer({canvas:this.canvas,antialias:true,alpha:true});
      this.renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio||1,1.5));
      this.scene=new THREE.Scene();this.camera=new THREE.PerspectiveCamera(35,1,.1,20);
      this.camera.position.set(2.8,1.8,4.2);this.camera.lookAt(0,1,0);
      this.scene.add(new THREE.HemisphereLight(0xe3dfcf,0x383e39,3));
      const key=new THREE.DirectionalLight(0xffd9aa,3);key.position.set(-3,4,4);this.scene.add(key);
    }
    if(this.rig?.actor.armorSet!==armorSet){
      if(this.rig){this.scene.remove(this.rig.root);this.rig.dispose();}
      this.rig=new Rig(actor('player',0,0,{armorSet,angle:0,hasShield:false}));this.scene.add(this.rig.root);
    }
    this.update(0);
  }
  update(clock){
    if(!this.rig)return;
    const width=this.canvas.clientWidth,height=this.canvas.clientHeight;if(!width||!height)return;
    if(this.width!==width||this.height!==height){this.renderer.setSize(width,height,false);this.width=width;this.height=height;this.camera.aspect=width/height;this.camera.updateProjectionMatrix();}
    this.rig.actor.angle=Math.sin(clock*.3)*.35;this.rig.update(0,clock);
    this.renderer.render(this.scene,this.camera);
  }
}
