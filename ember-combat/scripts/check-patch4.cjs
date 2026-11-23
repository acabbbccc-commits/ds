const { app, BrowserWindow } = require('electron');
const { mkdir, rename, writeFile } = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
app.commandLine.appendSwitch('disable-gpu-sandbox');
app.whenReady().then(async () => {
  const root = path.resolve(__dirname, '..');
  const out = path.join(root, 'qa', 'patch4-app');
  const { build } = await import('vite');
  const { isolateWitchRegression } = require('./witch-regression.cjs');
  await build({ plugins: [isolateWitchRegression()],root, logLevel:'error', define:{'import.meta.env.DEV':'true'}, build:{outDir:out,emptyOutDir:true}});
  await rename(path.join(out,'game.html'),path.join(out,'index.html'));
  const win = new BrowserWindow({width:1440,height:1000,show:false,webPreferences:{offscreen:true,backgroundThrottling:false,partition:"patch4-qa"}});
  const errors=[];
  win.webContents.on('console-message', e => { if(e.level === 'error' && !/fonts|ERR_BLOCKED/.test(e.message)) { errors.push(e.message); console.error(e.message); } });
  await win.loadFile(path.join(out,'index.html'));
  const js = code => win.webContents.executeJavaScript(code,true);
  for(let i=0;i<100;i++) {
    if(await js('!!window.__ember?.witchPlayer')) break;
    await new Promise(r=>setTimeout(r,100));
  }
  assert.equal(await js('!!window.__ember?.witchPlayer'),true);
  await js(`localStorage.setItem('ember-witch-bindings',JSON.stringify(window.__ember.witchPlayer.bindings.map(b=>({...b,modifier:b.modifier===3?10:b.modifier,key:b.id==='hammer'?'KeyI':b.key}))))`);
  const reloaded=new Promise(resolve=>win.webContents.once('did-finish-load',resolve));win.reload();await reloaded;
  for(let i=0;i<100;i++){if(await js('!!window.__ember?.witchPlayer'))break;await new Promise(r=>setTimeout(r,100));}
  assert.equal(await js(`window.__ember.witchPlayer.bindings.filter(b=>b.modifier===3).length===4&&window.__ember.witchPlayer.bindings.every(b=>b.modifier!==10)&&window.__ember.witchPlayer.bindings.find(b=>b.id==='hammer').key==='KeyI'`),true);
  await writeFile(path.join(root,'qa','patch4-title.png'),(await win.webContents.capturePage()).toPNG());
  const normalVitals=await js(`(()=>{window.__ember.start();const p=window.__ember.world.player;window.__ember.hud.update(0,window.__ember.world,window.__ember.scene,true);return {hp:p.maxHp,stamina:p.maxStamina,hpWidth:document.getElementById('hp-fill').parentElement.getBoundingClientRect().width,staminaWidth:document.getElementById('stamina-fill').parentElement.getBoundingClientRect().width};})()`);
  await js(`document.querySelector('[name="witch-player"][value="witch"]').click();window.__ember.start();window.__ember.world.aiFrozen=true;window.__ember.world.equipmentPaused=true;`);
  const witchVitals=await js(`(()=>{const w=window.__ember.world,p=w.player;return {hp:p.maxHp,currentHp:p.hp,stamina:p.maxStamina,currentStamina:p.stamina,base:w.rangedParryState.baseMaxStamina};})()`);
  assert.equal(witchVitals.hp,normalVitals.hp/4);assert.equal(witchVitals.currentHp,witchVitals.hp);
  assert.equal(witchVitals.stamina,normalVitals.stamina/4);assert.equal(witchVitals.currentStamina,witchVitals.stamina);assert.equal(witchVitals.base,witchVitals.stamina);
  const witchBars=await js(`(()=>{const c=window.__ember,p=c.world.player;c.hud.update(0,c.world,c.scene,true);const hp=document.getElementById('hp-fill').parentElement.getBoundingClientRect().width,st=document.getElementById('stamina-fill').parentElement.getBoundingClientRect().width;p.hp=p.maxHp/2;p.stamina=p.maxStamina/2;c.hud.update(0,c.world,c.scene,true);if(document.getElementById('hp-fill').style.transform!=='scaleX(0.5)'||document.getElementById('stamina-fill').style.transform!=='scaleX(0.5)')throw Error('Vital fills incorrect');p.hp=p.maxHp;p.stamina=p.maxStamina;c.hud.update(0,c.world,c.scene,true);return {hp,st};})()`);
  assert.ok(Math.abs(witchBars.hp-normalVitals.hpWidth/4)<0.03);assert.ok(Math.abs(witchBars.st-normalVitals.staminaWidth/4)<0.03);
  await js('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
  await writeFile(path.join(root,'qa','patch4-vitals.png'),(await win.webContents.capturePage()).toPNG());


  assert.equal(await js(`(()=>{
    const c=window.__ember,w=c.world,p=w.player,e=w.enemies[0];
    Object.assign(p,{x:0,z:0,angle:0});Object.assign(e,{x:0,z:1.5,angle:Math.PI});
    w.startAttack(e,'light');
    const options=c.hud.parryGauge.options,previous=options.parryGauge;options.parryGauge=true;
    c.hud.update(0,w,c.scene,true);
    if(c.hud.parryGauge.el.hidden)throw Error('Witch melee parry gauge hidden');
    options.parryGauge=false;c.hud.update(0,w,c.scene,true);
    if(!c.hud.parryGauge.el.hidden)throw Error('Gauge OFF ignored');options.parryGauge=previous;
    w.setState(p,'idle');if(!w.startParry(p))throw Error('Witch parry failed');
    for(const time of [0,0.1,0.25,0.45,0.7]){
      p.time=time;c.scene.update(0,w.clock,{move:{x:0,y:0},camera:{x:0,y:0}},false);
      const rig=c.scene.rigs.find(r=>r.actor===p),pose=c.scene.scene.getObjectByName('witch-player-witch').userData.parryRig;
      for(const name of ['lArm','lElbow'])for(const axis of ['x','y','z'])if(Math.abs(rig[name].rotation[axis]-pose[name].rotation[axis])>1e-9)throw Error('Parry pose mismatch '+name+axis);
      if(Math.abs(rig.spine.rotation.y-pose.spine.rotation.y)>1e-9)throw Error('Torso parry pose mismatch');
    }
    c.start();w.aiFrozen=true;w.equipmentPaused=true;return true;
  })()`),true);
  assert.equal(await js(`(()=>{
    const c=window.__ember,w=c.world,frame={move:{x:0,y:0},held:{},pressed:{},released:{}};
    for(const id of c.witchPlayer.bindings.map(b=>b.id)){
      c.start();w.aiFrozen=true;w.equipmentPaused=false;
      const p=w.player,e=w.enemies[0];Object.assign(p,{x:0,z:0,angle:0});Object.assign(e,{x:0,z:1.5,angle:Math.PI});w.lock=e;
      if(!c.witchPlayer.startSpell(id))throw Error('Cancel setup failed '+id);
      w.startAttack(e,'light');c.hud.parryGauge.options.parryGauge=true;c.hud.update(0,w,c.scene,true);
      if(c.hud.parryGauge.el.hidden)throw Error('Cancel gauge missing '+id);
      c.input.pad={axes:[],mapping:'standard',buttons:Array.from({length:16},(_,i)=>({pressed:i===6||i===3,value:i===6||i===3?1:0}))};
      w.controls(frame,1/60,0);
      if(p.state!=='parry'||w.buffer)throw Error('L2 priority cancel failed '+id);
      if(!w.events.some(e=>e.type==='attackCancelled'))throw Error('No cancel event '+id);
      c.input.pad=null;c.input.clear();
    }
    c.start();w.aiFrozen=true;w.equipmentPaused=false;
    c.witchPlayer.startSpell('astral');c.hud.parryGauge.options.parryGauge=false;c.hud.update(0,w,c.scene,true);
    c.input.pad={axes:[],mapping:'standard',buttons:Array.from({length:16},(_,i)=>({pressed:i===6,value:i===6?1:0}))};w.controls(frame,1/60,0);
    if(w.player.state!=='witchCast')throw Error('Cancelled without gauge');
    c.input.pad=null;c.input.clear();c.hud.parryGauge.options.parryGauge=true;
    const melee=c.witchPlayer.bindings.find(b=>b.id==='scythe'),astral=c.witchPlayer.bindings.find(b=>b.id==='astral');
    if(melee.button!==5||melee.modifier!==null||astral.modifier!==12||astral.button!==5)throw Error('R1 reassignment failed');
    c.start();w.aiFrozen=true;w.equipmentPaused=true;return true;
  })()`),true);
  const result = await js(`(()=>{
    const c=window.__ember,w=c.world,report=[];let p=w.player;
    w.equipmentPaused=false;
    const frame={move:{x:0,y:0},held:{},pressed:{},released:{}};
    for(const b of c.witchPlayer.bindings){
      c.start();w.aiFrozen=true;p=w.player;
      w.setState(p,'idle');p.stamina=p.maxStamina;p.hp=p.maxHp;
      const e=w.enemies[0];e.hp=e.maxHp;e.x=p.x;e.z=p.z+1.8;e.y=0;e.angle=Math.PI;w.setState(e,'idle');w.lock=e;
      const before=e.hp;
      if(!c.witchPlayer.startSpell(b.id)) throw Error('Rejected '+b.id);
      for(let i=0;i<210;i++)w.step(1/60,frame,0);
      if(e.hp===before)throw Error('No damage '+b.id);
      report.push({id:b.id,damage:before-e.hp});
    }
    c.start();w.aiFrozen=true;p=w.player;
    w.setState(p,'idle');p.stamina=p.maxStamina;
    if(!w.startParry(p)||p.state!=='parry'||p.hasShield)throw Error('Bare hand parry failed');
    const e=w.enemies[0];e.hp=e.maxHp;e.x=p.x;e.z=p.z+1.2;e.angle=Math.PI;
    p.time=0.1;const hp=p.hp;w.hit(e,p,{ar:100,poise:10,staminaDamage:10,kind:'light'});
    if(e.state!=='parried'||p.hp!==hp)throw Error('Parry contact failed');
    w.setState(p,'idle');
    if(!c.witchPlayer.startSpell('scythe')||p.state!=='critical')throw Error('Riposte failed');
    const before=e.hp;for(let i=0;i<100;i++)w.step(1/60,frame,0);
    if(e.hp===before)throw Error('Riposte damage failed '+JSON.stringify({state:p.state,time:p.time,finished:w.finished,enemy:e.state,hp:e.hp,fault:w.equipmentFault}));
    w.setState(p,'idle');p.stamina=p.maxStamina;
    c.input.keys.clear();c.input.pad={axes:[],mapping:'standard',buttons:Array.from({length:16},(_,i)=>({pressed:i===3||i===5,value:i===3||i===5?1:0}))};
    w.controls(frame,1/60,0);
    if(p.state!=='witchCast')throw Error('Triangle+R1 failed');
    c.input.pad=null;c.input.clear();
    for(const b of c.witchPlayer.bindings){
      c.start();w.aiFrozen=true;p=w.player;
      c.input.keys.add(b.key);w.controls(frame,1/60,0);
      if(p.state!=='witchCast')throw Error('Keyboard mapping failed '+b.id);
      c.input.keys.clear();
      c.start();w.aiFrozen=true;p=w.player;
      c.input.pad={axes:[],mapping:'standard',buttons:Array.from({length:16},(_,i)=>({pressed:i===b.button||i===b.modifier,value:i===b.button||i===b.modifier?1:0}))};
      w.controls(frame,1/60,0);
      if(p.state!=='witchCast')throw Error('Gamepad mapping failed '+b.id);
      c.input.pad=null;c.input.clear();
    }
    c.start();w.aiFrozen=true;p=w.player;
    dispatchEvent(new KeyboardEvent('keydown',{code:'Digit1'}));dispatchEvent(new KeyboardEvent('keyup',{code:'Digit1'}));
    w.controls(frame,1/60,0);
    if(p.state!=='witchCast')throw Error('Quick keyboard tap failed');
    if(w.equip(p,{weapon:'spear'})!==false)throw Error('Weapon equip was allowed');

    w.equipmentPaused=true;
    return report;
  })()`);
  await js('window.__ember.scene.update(0,window.__ember.world.clock,{move:{x:0,y:0},camera:{x:0,y:0}},false)');
  assert.equal(await js(`(()=>{
    const c=window.__ember,s=c.scene,rig=s.rigs.find(r=>r.actor===c.world.player);
    let checked=false;const render=s.renderer.render;
    s.renderer.render=function(...args){checked=true;if(rig.root.visible)throw Error('Normal rig visible during render');return render.apply(this,args);};
    try{s.update(0,c.world.clock,{move:{x:0,y:0},camera:{x:0,y:0}},false);}finally{s.renderer.render=render;}
    const model=s.scene.getObjectByName('witch-player-witch');
    if(!model.visible||model.scale.y>=1||model.userData.referenceHeight<1.5||model.userData.referenceHeight>2.5)throw Error('Incorrect player size '+model.scale.y+' / '+model.userData.referenceHeight);
    return checked;
  })()`),true);
  await writeFile(path.join(root,'qa','patch4-play.png'),(await win.webContents.capturePage()).toPNG());
  await js('window.__ember.input.queuedPressed.help=true');
  for(let i=0;i<50;i++){if(await js('document.getElementById("controls-dialog").open'))break;await new Promise(r=>setTimeout(r,50));}
  assert.equal(await js('document.getElementById("controls-dialog").open'),true);
  assert.equal(await js(`(()=>{
    const rows=[...document.querySelectorAll('#witch-controls-guide tr[data-attack]')],b=window.__ember.witchPlayer.bindings;
    if(rows.length!==10||b.length!==10)return false;
    if(new Set(b.map(x=>x.key)).size!==10||new Set(b.map(x=>x.button+':'+x.modifier)).size!==10)return false;
    return rows.every(row=>row.cells.length===3&&row.cells[1].textContent===b.find(x=>x.id===row.dataset.attack).key.replace(/^Key|^Digit/,'')&&!row.textContent.includes('未割り当て'));
  })()`),true);
  await writeFile(path.join(root,'qa','witch-controls.png'),(await win.webContents.capturePage()).toPNG());

  for(const id of ['astral','lotus','frost','thunder','eclipse','spiral','prism']){
    const visual=await js(`(()=>{
      const c=window.__ember,w=c.world;c.start();w.aiFrozen=true;w.equipmentPaused=false;
      Object.assign(w.player,{x:0,z:0,angle:0});
      for(const e of w.enemies)Object.assign(e,{hp:100000,maxHp:100000,x:0,z:6,angle:Math.PI});w.lock=w.enemies[0];
      c.witchPlayer.startSpell('${id}');
      const frame={move:{x:0,y:0},held:{},pressed:{},released:{}};
      const windup=w.player.data.windup;
      for(let i=0;i<Math.ceil(windup*60)+1;i++)w.step(1/60,frame,0);
      const root=c.scene.scene.getObjectByName('witch-player-magic');
      const bolts=root.children.filter(o=>o.userData.patternId==='${id}');
      const expected={astral:['ShapeGeometry',3],lotus:['SphereGeometry',9],frost:['ConeGeometry',7],eclipse:['TorusGeometry',32],spiral:['OctahedronGeometry',2],prism:['BoxGeometry',6]}['${id}'];
      if(expected&&(bolts.length!==expected[1]||bolts.some(b=>b.children[0].geometry.type!==expected[0]||b.children[0].material.blending!==2||!b.children.some(o=>o.isSprite))))throw Error('Incorrect graphics ${id}');
      if('${id}'==='thunder'&&!root.children.some(o=>o.children.length===6))throw Error('Thunder telegraph missing');
      if('${id}'==='prism'&&!root.children.some(o=>o.children.length===7))throw Error('Prism portal missing');
      if('${id}'==='thunder')for(let i=0;i<55;i++)w.step(1/60,frame,0);
      w.equipmentPaused=true;
      c.scene.update(0,w.clock,frame,false);
      c.scene.camera.position.set(0,13,-16);c.scene.camera.lookAt(0,0,2);
      c.scene.renderer.render(c.scene.scene,c.scene.camera);
      return {id:'${id}',bolts:bolts.length};
    })()`);
    await js('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
    console.log('Visual check',JSON.stringify(visual));
    await writeFile(path.join(root,'qa','patch4-magic-'+id+'.png'),(await win.webContents.capturePage()).toPNG());
  }
  const ascension=await js(`(()=>{
    const c=window.__ember,w=c.world,frame={move:{x:0,y:0},held:{},pressed:{},released:{}};
    c.start();w.aiFrozen=true;w.equipmentPaused=false;
    const p=w.player,e=w.enemies[0];Object.assign(p,{x:0,z:0,angle:0});Object.assign(e,{x:0,z:1.5,angle:Math.PI,hp:100000,maxHp:100000});
    c.scene.update(0,w.clock,frame,false);
    const original=c.scene.scene.getObjectByName('witch-player-witch'),height=original.userData.referenceHeight,scale=original.scale.y,hp=p.hp,maxStamina=p.maxStamina;
    w.setState(p,'idle');w.startParry(p);
    if(c.witchPlayer.form.parries!==0)throw Error('Parry swing counted');
    for(let i=0;i<3;i++){
      w.clock+=3.1;
      w.setState(p,'idle');w.setState(e,'idle');w.startParry(p);p.time=0.1;
      w.hit(e,p,{ar:100,poise:10,staminaDamage:10,kind:'light',projectile:i%2===1});
      if(c.witchPlayer.form.parries!==i+1||c.witchPlayer.form.goddess!==(i===2))throw Error('Incorrect form threshold '+i);
    }
    c.scene.update(0,w.clock,frame,false);c.hud.update(0,w,c.scene,true);
    const model=c.scene.scene.getObjectByName('witch-player-witch');
    if(model.userData.modelId!=='witch2'||model.userData.referenceHeight!==height||Math.abs(model.scale.y-scale)>1e-10)throw Error('Eris size differs from normal player');
    if(p.hp!==hp)throw Error('Unexpected heal on transformation');
    const staminaWidth=parseFloat(document.getElementById('stamina-fill').parentElement.style.width);
    if(Math.abs(staminaWidth-78*0.25*1.1)>1e-8)throw Error('Stamina bonus width incorrect '+staminaWidth);
    if(document.getElementById('witch-form-gauge').hidden||document.querySelector('#witch-form-gauge progress').value!==3)throw Error('Ascension gauge incorrect');
    const resolve=w.resolveHit,ars=[];
    w.resolveHit=function(attacker,target,data){ars.push(data.ar);return false;};
    w.hit(p,e,{ar:100,poise:0,kind:'critical'});w.hit(e,p,{ar:100,poise:0,kind:'light'});
    w.resolveHit=resolve;
    if(ars[0]!==200||ars[1]!==100)throw Error('Attack multiplier incorrect');
    w.setState(p,'idle');p.stamina=p.maxStamina;w.lock=e;
    c.witchPlayer.startSpell('astral');
    for(let i=0;i<100;i++)w.step(1/60,frame,0);
    const fx=c.scene.scene.getObjectByName('witch-player-magic');
    if(!fx.children.some(o=>o.userData.patternId==='prism')||!fx.children.some(o=>o.children.length===6))throw Error('Automatic thunder/prism missing');
    if(p.stamina<maxStamina-28-0.01)throw Error('Auxiliary spell spent extra stamina');
    for(let i=0;i<600;i++)w.step(1/60,frame,0);
    Object.assign(p,{x:0,z:0,angle:0});Object.assign(e,{x:0,z:1.5,angle:Math.PI});w.setState(e,'idle');w.hitstop=0;
    w.setState(p,'idle');p.stamina=p.maxStamina;
    c.witchPlayer.startSpell('scythe');
    let melee=[];const originalHit=w.hit;
    w.hit=function(attacker,target,data,...args){if(attacker===p)melee.push(data.ar);return originalHit.call(this,attacker,target,data,...args);};
    for(let i=0;i<84;i++)w.step(1/60,frame,0);
    w.hit=originalHit;
    if(melee.length!==2||!w.events.some(e=>e.type==='witchExtraMelee'&&e.kind==='lance'))throw Error('Simultaneous melee missing '+JSON.stringify({hits:melee,state:p.state,time:p.time,x:p.x,z:p.z,ex:e.x,ez:e.z}));
    if(p.state!=='witchCast')throw Error('Extra melee changed animation');
    w.setState(p,'idle');w.setState(e,'idle');w.startParry(p);p.time=0.1;w.hit(e,p,{ar:100,poise:10,staminaDamage:10,kind:'light'});
    if(c.witchPlayer.form.parries!==3)throw Error('Gauge overflow');
    w.equipmentPaused=true;c.hud.update(0,w,c.scene,true);c.scene.update(0,w.clock,frame,false);
    return {parries:c.witchPlayer.form.parries,goddess:c.witchPlayer.form.goddess,normalHeight:height,erisHeight:model.userData.referenceHeight,scale,erisScale:model.scale.y};
  })()`);
  console.log('Ascension check',JSON.stringify(ascension));
  await js('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
  await writeFile(path.join(root,'qa','patch4-eris.png'),(await win.webContents.capturePage()).toPNG());
  await js('window.__ember.start()');
  assert.equal(await js('window.__ember.witchPlayer.form.parries===0&&!window.__ember.witchPlayer.form.goddess'),true);
  const warps=await js(`(()=>{
    const c=window.__ember,w=c.world,frame={move:{x:0,y:0},held:{},pressed:{},released:{}},report=[];
    for(const [x,z,dx,dz] of [[0,0,0,1],[0,0,0,-1],[0,0,1,0],[0,0,-1,0],[0,0,1,1],[0,0,0,0],[10.5,10.5,1,1],[-10.5,-10.5,-1,-1]]){
      c.start();w.aiFrozen=true;w.equipmentPaused=false;
      const p=w.player;Object.assign(p,{x,z,angle:0});for(const e of w.enemies){e.x=8;e.z=-8;}
      const stamina=p.stamina;
      if(!w.startRoll(p,{x:dx,z:dz})||p.state!=='witchWarp')throw Error('Witch roll was not a warp');
      if(Math.abs(Math.hypot(p.x-x,p.z-z)-10)>1e-8||Math.abs(p.x)>10.5||Math.abs(p.z)>10.5)throw Error('Warp distance/bounds incorrect');
      if(p.stamina!==stamina-20||!w.invulnerable(p))throw Error('Warp cost/invulnerability incorrect');
      if(x===0&&z===0){const length=Math.hypot(dx,dz);if(length&&Math.abs(p.x-10*dx/length)>1e-8)throw Error('Warp direction incorrect');if(!length&&p.z!==-10)throw Error('Backstep did not warp backwards');}
      const hp=p.hp;w.hit(w.enemies[0],p,{ar:100,poise:10,staminaDamage:10,kind:'light'});if(p.hp!==hp)throw Error('Warp took damage');
      const destination={x:p.x,z:p.z};
      c.scene.update(0,w.clock,frame,false);
      const model=c.scene.scene.getObjectByName('witch-player-witch');if(Math.abs(model.scale.y-model.userData.baseScale*0.25)>1e-8)throw Error('Warp shrink missing');
      for(let i=0;i<25;i++)w.step(1/60,frame,0);
      c.scene.update(0,w.clock,frame,false);
      if(p.state!=='idle'||w.invulnerable(p)||Math.hypot(p.x-destination.x,p.z-destination.z)>1e-8||Math.abs(model.scale.y-model.userData.baseScale)>1e-8)throw Error('Warp recovery incorrect');
      if(w.events.some(e=>e.type==='roll'))throw Error('Legacy roll emitted');
      report.push({from:{x,z},to:destination});
    }
    c.start();w.aiFrozen=true;w.equipmentPaused=false;
    const p=w.player;Object.assign(p,{x:0,z:0,angle:0});for(const e of w.enemies){e.x=8;e.z=-8;}
    w.controls({...frame,move:{x:0,y:-1},pressed:{dodge:true},held:{dodge:true}},1/60,0);
    w.controls({...frame,move:{x:0,y:-1},released:{dodge:true}},1/60,0);
    if(p.state!=='witchWarp')throw Error('Dodge press/release did not warp');
    c.start();w.aiFrozen=true;w.equipmentPaused=false;p.stamina=0;
    const current=w.player;current.stamina=0;const from={x:current.x,z:current.z};
    if(w.startRoll(current,{x:1,z:0})!==false||current.x!==from.x||current.z!==from.z)throw Error('Warp ignored stamina restriction');
    return report;
  })()`);
  console.log('Warp check',JSON.stringify(warps));
  for(const id of ['scythe','lance','hammer']){
    await js(`(()=>{
      const c=window.__ember,w=c.world;c.start();w.aiFrozen=true;w.equipmentPaused=false;
      const p=w.player,e=w.enemies[0];Object.assign(p,{x:0,z:0,angle:0});Object.assign(e,{x:0,z:1.2,angle:Math.PI,hp:10000,maxHp:10000});
      w.comboState.enabled=false;
      w.setState(e,'parried',3,{parriedBy:p.id});
      if(!c.witchPlayer.startSpell('${id}')||p.state!=='critical')throw Error('Witch critical did not start ${id}');
      const frame={move:{x:0,y:0},held:{},pressed:{},released:{}};
      for(let i=0;i<200&&p.time<0.72;i++)w.step(1/60,frame,0);
      c.scene.update(0,w.clock,frame,false);
      const effect=c.scene.scene.getObjectByName('witch-critical-${id}');
      if(!effect||!effect.visible||effect.scale.x<=0||!effect.children.some(o=>o.isSprite))throw Error('Witch critical effect missing ${id}');
      if(p.data.hit||e.hp!==10000)throw Error('Critical damage happened before contact ${id}');
      w.equipmentPaused=true;
    })()`);
    await js('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
    await writeFile(path.join(root,'qa','witch-critical-'+id+'.png'),(await win.webContents.capturePage()).toPNG());
    await js(`(()=>{
      const c=window.__ember,w=c.world;w.equipmentPaused=false;
      const p=w.player,e=w.enemies[0],frame={move:{x:0,y:0},held:{},pressed:{},released:{}};
      for(let i=0;i<70;i++)w.step(1/60,frame,0);
      if(e.hp>=10000||w.events.filter(e=>e.type==='witchCriticalImpact').length!==1)throw Error('Critical impact must occur exactly once ${id}');
      for(let i=0;i<200;i++)w.step(1/60,frame,0);
      c.scene.update(0,w.clock,frame,false);
      if(c.scene.scene.getObjectByName('witch-critical-${id}'))throw Error('Critical effect not removed ${id}');
      w.equipmentPaused=true;
    })()`);
  }
  const timerCheck=await js(`(()=>{
    const c=window.__ember,w=c.world,frame={move:{x:0,y:0},held:{},pressed:{},released:{}};
    c.start();w.aiFrozen=true;w.equipmentPaused=false;
    if(c.witchPlayer.timeLimit.remaining!==90)throw Error('Timer did not start at 90');
    w.equipmentPaused=true;w.step(50,frame,0);if(c.witchPlayer.timeLimit.remaining!==90)throw Error('Timer advanced while paused');w.equipmentPaused=false;
    w.step(89.5,frame,0);
    if(c.witchPlayer.timeLimit.remaining!==0.5||w.finished||w.player.hp<=0)throw Error('Early timeout');
    c.hud.update(0,w,c.scene,true);
    if(document.getElementById('witch-time-limit').hidden||document.querySelector('#witch-time-limit progress').value!==0.5)throw Error('Timer UI incorrect');
    w.startRoll(w.player,{x:1,z:0});w.step(0.25,frame,0);w.hitstop=1;
    if(!w.invulnerable(w.player))throw Error('Timeout invulnerability setup failed');
    w.step(0.25,frame,0);
    if(!c.witchPlayer.timeLimit.expired||c.witchPlayer.timeLimit.remaining!==0||w.player.hp!==0||w.outcome!=='defeat'||w.player.state!=='dead')throw Error('Timeout failed to kill witch');
    w.step(0.1,frame,0);if(w.events.filter(e=>e.type==='defeat').length!==1)throw Error('Timeout defeat repeated');
    c.start();w.aiFrozen=true;w.equipmentPaused=false;
    if(c.witchPlayer.timeLimit.remaining!==90||c.witchPlayer.timeLimit.expired)throw Error('Retry timer not reset');
    w.step(89.9,frame,0);w.hitstop=0;
    const controls=w.controls;
    try{
      w.controls=function(...args){const result=controls.apply(this,args);for(const e of this.live()){e.hp=0;this.kill(e);}return result;};
      w.step(0.1,frame,0);
    }finally{w.controls=controls;}
    if(w.outcome!=='victory'||c.witchPlayer.timeLimit.expired||w.player.hp<=0)throw Error('Victory at deadline was not preserved');
    const remaining=c.witchPlayer.timeLimit.remaining;w.step(2,frame,0);if(c.witchPlayer.timeLimit.remaining!==remaining)throw Error('Timer kept running after victory');
    c.start();w.reset({...w.options,mode:'wave'});c.scene.bind(w);c.hud.reset(w);w.aiFrozen=true;w.equipmentPaused=false;
    w.step(45,frame,0);for(const e of w.live()){e.hp=0;w.kill(e);}w.step(0.1,frame,0);
    if(w.wave!==2||c.witchPlayer.timeLimit.remaining>45)throw Error('Wave reset timer');
    w.step(45,frame,0);if(w.outcome!=='defeat'||!c.witchPlayer.timeLimit.expired)throw Error('Wave timeout failed');
    c.hud.update(0,w,c.scene,true);w.equipmentPaused=true;
    return {limit:90,deadlineDefeat:true,invulnerabilityBypassed:true,waveTimer:true,deadlineVictory:true};
  })()`);
  console.log('Timer check',JSON.stringify(timerCheck));
  await js('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
  await writeFile(path.join(root,'qa','witch-timeout.png'),(await win.webContents.capturePage()).toPNG());
  await js('window.__ember.start();window.__ember.input.queuedPressed.help=true');
  for(let i=0;i<50;i++){if(await js('window.__ember.mode==="pause"'))break;await new Promise(r=>setTimeout(r,50));}
  assert.equal(await js(`(()=>{const c=window.__ember,before=c.witchPlayer.timeLimit.remaining;c.world.step(2);return c.mode==='pause'&&c.witchPlayer.timeLimit.remaining===before;})()`),true);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({attacks:result,parry:true,riposte:true,chord:true,errors},null,2));
  await js(`window.__ember.home();document.querySelector('[name="witch-player"][value="normal"]').click();window.__ember.start();`);
  assert.equal(await js('window.__ember.world.player.witchPlayer'),false);
  assert.equal(await js('window.__ember.world.player.maxHp'),normalVitals.hp);
  assert.equal(await js('window.__ember.world.player.maxStamina'),normalVitals.stamina);
  assert.equal(await js(`(()=>{const c=window.__ember;c.hud.update(0,c.world,c.scene,true);return document.getElementById('hp-fill').parentElement.style.width===''&&document.getElementById('stamina-fill').parentElement.style.width==='';})()`),true);
  assert.equal(await js(`(()=>{const w=window.__ember.world;return w.startRoll(w.player,{x:0,z:1})&&w.player.state==='roll';})()`),true);
  assert.equal(await js(`(()=>{const c=window.__ember;c.world.aiFrozen=true;c.world.step(120);return c.witchPlayer.timeLimit.remaining===90&&!c.witchPlayer.timeLimit.expired&&document.getElementById('witch-time-limit').hidden;})()`),true);
  app.quit();
}).catch(error=>{console.error(error);app.exit(1);});
