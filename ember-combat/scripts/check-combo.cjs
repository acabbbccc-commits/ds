const { app, BrowserWindow } = require('electron');
const { mkdir, rename, writeFile } = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'qa', 'screenshots', 'combo');
let win;
const errors = [];
const js = async code => {
  try { return await win.webContents.executeJavaScript(code, true); }
  catch (error) { console.error(code, errors); throw error; }
};

async function screenshot(name) {
  await js(`(() => {
    const c = window.__ember;
    c.scene.update(1/60, c.world.clock, {move:{x:0,y:0},camera:{x:0,y:0}}, false);
    c.hud.update(0, c.world, c.scene, true);
  })()`);
  await js('new Promise(resolve => window.comboRAF(() => window.comboRAF(resolve)))');
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await writeFile(path.join(out, name + '.png'), (await win.webContents.capturePage()).toPNG());
      return;
    } catch (error) {
      if (!error.message.includes('UnknownVizError') || attempt === 2) throw error;
      await js('new Promise(resolve => window.comboRAF(() => window.comboRAF(resolve)))');
    }
  }
}

async function run() {
  await mkdir(out, { recursive: true });
  const { build } = await import('vite');
  const buildDir = path.join(out, 'app');
  await build({ root, logLevel: 'error', define: { 'import.meta.env.DEV': 'true' }, build: { outDir: buildDir, emptyOutDir: true } });
  await rename(path.join(buildDir, 'game.html'), path.join(buildDir, 'index.html'));
  win = new BrowserWindow({ show: false, width: 1440, height: 1000, webPreferences: { offscreen: true, backgroundThrottling: false, partition: 'combo-qa', sandbox: true, contextIsolation: true } });
  win.webContents.on('console-message', event => {
    if (event.level === 'error' && !/fonts.googleapis|ERR_BLOCKED_BY_CLIENT/.test(event.message)) errors.push(event.message);
  });
  win.webContents.on('render-process-gone', (_event, details) => errors.push(details.reason));
  win.webContents.session.webRequest.onBeforeRequest({ urls: ['https://fonts.googleapis.com/*', 'https://fonts.gstatic.com/*'] }, (_details, callback) => callback({ cancel: true }));
  await win.loadFile(path.join(buildDir, 'index.html'));
  win.webContents.focus();
  assert.equal(await js('!!window.__ember?.world.comboState'), true);
  assert.equal(await js('document.getElementById("combo-demonstration-off").checked'), true);
  await js('document.getElementById("combo-demonstration-on").click()');
  await js(`(() => {
    window.comboRAF = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = () => 0;
    Object.defineProperty(navigator, 'getGamepads', {value: () => [], writable: true});
    const c = window.__ember;
    c.patch8.setEnabled(false);
    c.world.comboState.config.continuousCombos = false;
    c.start();
    const w = c.world;
    w.reset({encounter:'group',weapon:'sword'});
    w.aiFrozen = true;
    const p = w.player, [target, near, far] = w.enemies;
    Object.assign(p, {x:0,y:0,z:0,angle:0});
    Object.assign(target, {x:0,y:0,z:2,angle:Math.PI,hp:9999,maxHp:9999});
    Object.assign(near, {x:2,y:0,z:1,hp:9999,maxHp:9999});
    Object.assign(far, {x:10,y:0,z:10,hp:9999,maxHp:9999});
    c.scene.bind(w); c.hud.reset(w);
    w.setState(p, 'parry', .8); p.time = .1;
    if(!w.hit(target,p,{ar:10,poise:0,bleed:0,kind:'light'})) throw Error('Parry failed');
    w.hitstop = 0; w.setState(p,'idle');
    c.world.comboState.session.sequence = ['light','heavy','light'];
    window.comboEvents = [];
    window.comboStep = frame => {
      w.step(1/120,frame || {move:{x:0,y:0},pressed:{},held:{},released:{}},0);
      for(const e of w.drainEvents()) {
        window.comboEvents.push(e);
        c.scene.event(e); c.hud.event(e,w,c.scene);
      }
    };
    window.comboUntil = time => {
      for(let i=0;c.world.comboState.session && c.world.comboState.session.phase !== 'executing' && c.world.comboState.session.elapsed + 1/240 < time;i++) {
        if(i>1000) throw Error('Input timeout');
        window.comboStep();
      }
    };
    window.comboUntil(.6);
  })()`);
  await screenshot('preview');
  await js('window.comboUntil(1.54)');
  await screenshot('input');
  for (const [i, action] of ['light', 'heavy', 'light', 'light'].entries()) {
    const time = i < 3 ? 1.54 + i * 0.5 : 3.04;
    await js(`window.comboUntil(${time})`);
    if (i < 3) {
      const key = action === 'light' ? 'J' : 'K';
      win.webContents.sendInputEvent({ type: 'keyDown', keyCode: key });
      await js(`(async () => {
        const c = window.__ember;
        for (let frame = 0; !c.input.queuedPressed[${JSON.stringify(action)}] && frame < 30; frame++) {
          await new Promise(resolve => window.comboRAF(resolve));
        }
        const input = c.input.poll();
        if (!input.pressed[${JSON.stringify(action)}]) throw Error('Keyboard press was not delivered: ${key}');
        window.comboStep(input);
      })()`);
      win.webContents.sendInputEvent({ type: 'keyUp', keyCode: key });
      await js(`(async () => {
        const c = window.__ember;
        for (let frame = 0; c.input.keys.has('Key${key}') && frame < 30; frame++) {
          await new Promise(resolve => window.comboRAF(resolve));
        }
        if (c.input.keys.has('Key${key}')) throw Error('Keyboard release was not delivered: ${key}');
        window.comboStep(c.input.poll());
      })()`);
    } else {
      const snapshot = await js(`(() => {
        const c=window.__ember;
        return {results:c.world.comboState.session.results,hp:c.world.enemies[0].hp,state:c.world.player.state};
      })()`);
      assert.deepEqual(snapshot.results, [true, true, true, null]);
      assert.equal(snapshot.hp, 9999);
      assert.equal(snapshot.state, 'idle');
      await screenshot('finisher');
      assert.equal(await js('document.getElementById("combo-finisher-key").textContent'), 'J');
      assert.equal(await js('document.getElementById("combo-finisher-key").hidden'), false);
      await js('window.__ember.input.pad={connected:true,index:0,id:"Preview QA"};void 0');
      await screenshot('finisher-gamepad');
      assert.equal(await js('document.getElementById("combo-finisher-key").textContent'), 'R1');
      await js('window.__ember.input.pad=null;void 0');
      await js(`(() => {
        const c=window.__ember;
        c.input.clear();
        const pad={connected:true,index:0,id:'Combo QA',mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:16},(_,i)=>({pressed:i===5,value:i===5?1:0}))};
        navigator.getGamepads=()=>[pad];
        window.comboStep(c.input.poll());
        pad.buttons[5]={pressed:false,value:0};
        window.comboStep(c.input.poll());
        navigator.getGamepads=()=>[];
        if(c.world.comboState.session.results.some(result=>result!==true))throw Error('Gamepad finisher failed');
      })()`);
    }
  }
  await js(`(() => {for(let i=0;i<140;i++)window.comboStep();})()`);
  await screenshot('strike');
  assert.equal(await js('document.getElementById("combo-status").hidden'), false);
  assert.ok(await js('document.getElementById("combo-status").textContent.includes("コンボ成功")'));
  await js(`(() => {for(let i=0;i<120;i++)window.comboStep();})()`);
  assert.equal(await js('window.__ember.world.player.state'), 'critical');
  await screenshot('critical-finisher');
  await js(`(() => {
    const c=window.__ember;
    for(let i=0;c.world.comboState.session;i++) {
      if(i>2000)throw Error('Execution timeout');
      window.comboStep();
    }
  })()`);
  await screenshot('totals');
  const result = await js(`(() => {
    const c=window.__ember,events=window.comboEvents;
    return {
      targetHits:events.filter(e=>e.type==='hit'&&e.id===c.world.enemies[0].id),
      splashHits:events.filter(e=>e.type==='hit'&&e.id===c.world.enemies[1].id),
      totals:events.filter(e=>e.type==='comboTotal'),
      motions:events.filter(e=>(e.type==='attackStart'&&e.combo||e.type==='criticalStart')).length,
      hp:c.world.enemies.map(e=>e.hp),
      popups:[...document.querySelectorAll('#damage-numbers .damage-number')].map(e=>e.textContent),
      readout:[...document.getElementById('combo-damage-readout').children].map(e=>e.textContent),
      readoutHidden:document.getElementById('combo-damage-readout').hidden,
      fault:c.world.equipmentFault||null,
      gaugeHidden:document.getElementById('combo-gauge').hidden
    };
  })()`);
  assert.equal(result.motions, 4);
  assert.equal(result.targetHits.length, 4);
  assert.deepEqual(result.targetHits.map(e=>e.damage), [25,25,25,25]);
  assert.deepEqual(result.splashHits.map(e=>e.damage), [25,25,25,25]);
  assert.deepEqual(result.hp, [9899,9899,9999]);
  assert.equal(result.totals.length, 2);
  assert.ok(result.popups.length > 0 && result.popups.every(text => /^\d+$/.test(text)));
  assert.deepEqual(result.readout, ['ダメージ累計', '100', '4 HIT']);
  assert.equal(result.readoutHidden, false);
  assert.equal(result.gaugeHidden, true);
  assert.equal(result.fault, null);
  await js(`(() => {
    const c=window.__ember,w=c.world;
    w.reset({encounter:'soldier',weapon:'blackKnightSword'});w.aiFrozen=true;
    c.scene.bind(w);c.hud.reset(w);
    const p=w.player,t=w.enemies[0];
    Object.assign(p,{x:0,z:0,angle:0});Object.assign(t,{x:0,z:2,angle:Math.PI});
    w.setState(t,'parried',2.6,{parriedBy:p.id});
    c.hud.update(0,w,c.scene,true);
    if(document.getElementById('combo-gauge').hidden)throw Error('Second combo missing');
  })()`);
  win.setContentSize(480, 800);
  await screenshot('mobile');
  win.setContentSize(1200, 900);
  await js(`(() => {
    const c=window.__ember,w=c.world;
    c.home();document.querySelector('[name="witch-player"][value="witch"]').checked=true;c.start();
    w.reset({encounter:'group',weapon:'sword'});w.aiFrozen=true;
    const p=w.player,[target,near,far]=w.enemies;
    if(!p.witchPlayer)throw Error('Witch setup failed');
    Object.assign(p,{x:0,y:0,z:0,angle:0});
    Object.assign(target,{x:0,y:0,z:2,angle:Math.PI,hp:9999,maxHp:9999});
    Object.assign(near,{x:2,y:0,z:1,hp:9999,maxHp:9999});
    Object.assign(far,{x:10,y:0,z:10,hp:9999,maxHp:9999});
    c.scene.bind(w);c.hud.reset(w);c.input.clear();
    w.setState(p,'parry',.8);p.time=.1;
    w.hit(target,p,{ar:10,poise:0,bleed:0,kind:'light'});
    w.hitstop=0;w.setState(p,'idle');
    c.world.comboState.session.sequence=['light','heavy','light'];
    w.drainEvents();window.comboEvents=[];
  })()`);
  for (const [i, key] of ['1', '2', 'J', 'J'].entries()) {
    await js(`window.comboUntil(${i < 3 ? 1.54 + i * 0.5 : 3.04})`);
    const code = i < 2 ? 'Digit' + key : 'Key' + key;
    await js(`document.body.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,code:${JSON.stringify(code)},key:${JSON.stringify(key)}}));void 0`);
    const inputResult = await js(`(() => {
      const c=window.__ember,frame=c.input.poll();
      window.comboStep(frame);
      return {pressed:frame.pressed,results:c.world.comboState.session?.results,state:c.world.player.state,
        keys:[...c.input.keys],history:c.input.history.slice(-2),active:document.activeElement.tagName};
    })()`);
    assert.equal(inputResult.results?.[i], true, JSON.stringify({ key, ...inputResult }));
    await js(`document.body.dispatchEvent(new KeyboardEvent('keyup',{bubbles:true,code:${JSON.stringify(code)},key:${JSON.stringify(key)}}));void 0`);
    await js('window.comboStep(window.__ember.input.poll());void 0');
  }
  await js(`(() => {for(let i=0;i<140;i++)window.comboStep();})()`);
  await screenshot('witch-strike');
  const witch = await js(`(() => {
    const c=window.__ember;
    for(let i=0;c.world.comboState.session;i++) {
      if(i>2000)throw Error('Witch execution timeout');
      window.comboStep();
    }
    window.comboStep(c.input.poll());window.comboStep(c.input.poll());
    return {motions:window.comboEvents.filter(e=>(e.type==='attackStart'&&e.combo||e.type==='criticalStart')).length,
      spells:window.comboEvents.filter(e=>e.type==='attackStart'&&!e.combo).length,
      state:c.world.player.state,fault:c.world.equipmentFault||null};
  })()`);
  assert.equal(witch.motions, 4);
  assert.equal(witch.spells, 0);
  assert.equal(witch.state, 'idle');
  assert.equal(witch.fault, null);
  const partial = await js(`(() => {
    const c=window.__ember,w=c.world,rows=[];
    c.home();document.querySelector('[name="witch-player"][value="normal"]').checked=true;c.start();
    for(const weapon of ['sword','blackKnightSword','balderSideSword','rapier'])for(const results of [[true,false,true,true],[false,true,false,true]]) {
      w.reset({encounter:'group',weapon});w.aiFrozen=true;
      const p=w.player,target=w.enemies[0];
      Object.assign(p,{x:0,y:0,z:0,angle:0});Object.assign(target,{x:0,y:0,z:2,angle:Math.PI,hp:99999,maxHp:99999});
      c.scene.bind(w);c.hud.reset(w);
      w.setState(target,'parried',2.6,{parriedBy:p.id});
      c.world.comboState.session.sequence=['light','heavy','light'];
      c.world.comboState.session.results=[...results];c.world.comboState.session.elapsed=3.04;
      window.comboEvents=[];w.drainEvents();
      window.comboStep({move:{x:0,y:0},pressed:{light:true},held:{},released:{}});
      const expected=c.world.comboState.session.plans.reduce((sum,plan)=>sum+(plan.data.windows?.length||1),0);
      const duration=c.world.comboState.session.normalDuration,start=c.world.comboState.session.executionStarted;
      for(let i=0;c.world.comboState.session;i++) {
        if(i>1500)throw Error('Partial combo timeout');
        window.comboStep();
        if(i%2===0)c.scene.update(1/60,w.clock,{move:{x:0,y:0},camera:{x:0,y:0}},false);
        const rig=c.scene.rigs[0];
        if(!rig.rArm.quaternion.toArray().every(Number.isFinite))throw Error('Invalid partial pose');
      }
      const hits=window.comboEvents.filter(e=>e.type==='hit'&&e.id===target.id).length;
      if(hits!==expected)throw Error('Missing multi-hit contact');
      if(Math.abs(w.clock-start-duration)>1/30)throw Error('Failed input reserved time');
      rows.push({weapon,results,hits,duration});
    }
    return rows;
  })()`);
  await js(`(() => {
    const c=window.__ember,w=c.world;
    c.world.comboState.config.continuousCombos=true;
    w.reset({encounter:'group',weapon:'sword'});w.aiFrozen=true;
    const p=w.player,[target,near,far]=w.enemies;
    Object.assign(p,{x:0,y:0,z:0,angle:0});
    Object.assign(target,{x:0,y:0,z:2,angle:Math.PI,hp:999999,maxHp:999999});
    Object.assign(near,{x:9,z:9});Object.assign(far,{x:-9,z:-9});
    c.scene.bind(w);c.hud.reset(w);window.comboEvents=[];
    w.setState(target,'parried',2.6,{parriedBy:p.id});
  })()`);
  const chain=[];
  for(const count of [3,4,5]) {
    const gauge = await js(`(() => {
      const c=window.__ember,current=c.world.comboState.session;
      if(current.sequence.length!==${count})throw Error('Wrong continuation length');
      current.sequence=Array.from({length:${count}},(_,i)=>i%2?'heavy':'light');
      c.hud.update(0,c.world,c.scene,true);
      return {segments:document.querySelectorAll('#combo-gauge .combo-button').length,
        seconds:current.segmentSeconds,blue:getComputedStyle(document.querySelector('.combo-segment.r1')).stroke,
        red:getComputedStyle(document.querySelector('.combo-segment.r2')).stroke};
    })()`);
    assert.equal(gauge.segments,count);
    assert.equal(gauge.seconds,1.5/count);
    assert.equal(gauge.blue,'rgb(76, 186, 255)');
    assert.equal(gauge.red,'rgb(255, 99, 117)');
    if(count>3) {
      assert.equal(await js('document.getElementById("combo-status").hidden'),false);
      assert.ok(await js('document.getElementById("combo-status").textContent.includes("連続コンボ発動")'));
    }
    await screenshot('continuous-'+count);
    const row=await js(`(() => {
      const c=window.__ember,current=c.world.comboState.session,start=window.comboEvents.length;
      for(let i=0;i<current.sequence.length;i++) {
        window.comboUntil(1.5+i*current.segmentSeconds+.03);
        window.comboStep({move:{x:0,y:0},pressed:{[current.sequence[i]]:true},held:{},released:{}});
      }
      window.comboUntil(3.03);
      window.comboStep({move:{x:0,y:0},pressed:{light:true},held:{},released:{}});
      for(let i=0;c.world.comboState.session===current;i++) {
        if(i>2500)throw Error('Continuation timeout');window.comboStep();
        if(i%2===0)c.scene.update(1/60,c.world.clock,{move:{x:0,y:0},camera:{x:0,y:0}},false);
      }
      const events=window.comboEvents.slice(start);
      return {normal:events.filter(e=>e.type==='attackStart'&&e.combo).length,
        critical:events.filter(e=>e.type==='criticalStart').length,
        next:c.world.comboState.session?.sequence.length||null};
    })()`);
    assert.equal(row.normal,count);assert.equal(row.critical,1);
    assert.equal(row.next,count===5?null:count+1);
    chain.push({count,...gauge,...row});
  }
  const postComboGauge=await js(`(() => {
    const c=window.__ember,w=c.world,p=w.player,enemy=w.enemies[1];
    Object.assign(enemy,{x:p.x,y:0,z:p.z+1.5,angle:Math.PI,weapon:'sword'});
    w.setState(enemy,'idle');w.startAttack(enemy,'light');
    c.hud.parryGauge.options.parryGauge=true;
    c.hud.update(0,w,c.scene,true);
    const hp=p.hp,blocked=w.hit(enemy,p,{ar:1000,poise:10,kind:'light',bleed:0})===false;
    return {visible:!c.hud.parryGauge.el.hidden,invulnerable:w.invulnerable(p),blocked,hpUnchanged:p.hp===hp};
  })()`);
  assert.deepEqual(postComboGauge,{visible:true,invulnerable:true,blocked:true,hpUnchanged:true});
  await screenshot('post-combo-parry-gauge');
  assert.equal(await js(`(() => {
    const w=window.__ember.world,p=w.player,enemy=w.enemies[1],hp=p.hp;
    if(!w.startParry(p))return false;
    p.time=.1;
    return w.hit(enemy,p,{ar:1000,poise:10,kind:'light',bleed:0}) &&
      w.comboState.session?.target===enemy && p.hp===hp;
  })()`),true);
  const cueAudio = await js(`(async () => {
    const c=window.__ember,s=c.sound;
    await s.unlock();
    const volume=s.master.gain.value;
    s.master.gain.value=0;
    const original=s.playSample,played=[];
    s.playSample=function(name,...args){const ok=original.call(this,name,...args);played.push({name,offset:args[0]||0,ok});return ok;};
    try {
      s.play({type:'comboCue',button:'light',demonstration:true});
      s.play({type:'comboCue',button:'heavy',demonstration:false});
      return {played,durations:['combo:light','combo:heavy'].map(name=>s.samples.get(name).duration)};
    } finally {s.playSample=original;s.master.gain.value=volume;}
  })()`);
  assert.deepEqual(cueAudio.played,[{name:'combo:light',offset:0,ok:true},{name:'combo:heavy',offset:0,ok:true}]);
  assert.deepEqual(cueAudio.durations,[1,1]);
  assert.deepEqual(errors, []);
  await writeFile(path.join(out, 'result.json'), JSON.stringify({ ...result, witch, partial, chain, postComboGauge, cueAudio, errors }, null, 2));
  console.log(JSON.stringify({ motions: result.motions, hits: result.targetHits.length, splashHits: result.splashHits.length, total: result.readout, witch, partial, chain, errors }));
  app.quit();
}

app.whenReady().then(run).catch(error => { console.error(error); app.exit(1); });
