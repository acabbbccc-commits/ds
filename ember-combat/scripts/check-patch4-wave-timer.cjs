const {app,BrowserWindow}=require('electron');
const {writeFile,rename}=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');
const { isolateWitchRegression } = require('./witch-regression.cjs');
app.whenReady().then(async()=>{
  const root=path.resolve(__dirname,'..');
  const {build}=await import('vite');
  const out=path.join(root,'qa','patch4-wave-timer-app');
  await build({ plugins: [isolateWitchRegression()],root,logLevel:'error',define:{'import.meta.env.DEV':'true'},build:{outDir:out,emptyOutDir:true}});
  await rename(path.join(out,'game.html'),path.join(out,'index.html'));
  const win=new BrowserWindow({width:1440,height:1000,show:false,webPreferences:{offscreen:true,backgroundThrottling:false,partition:'patch4-wave-timer'}});
  win.webContents.on('console-message',e=>{if(e.level==='error')console.error(e.message);});
  const js=code=>win.webContents.executeJavaScript(code,true);
  await win.loadFile(path.join(out,'index.html'));
  await js('new Promise(resolve=>setTimeout(resolve,250))');
  assert.equal(await js('!!window.__ember?.witchPlayer'),true);
  for(const difficulty of ['easy','normal','hard','extreme'])for(let stage=1;stage<=5;stage++){
    await js(`window.__ember.home();document.querySelector('[name="witch-player"][value="witch"]').checked=true;document.querySelector('[data-wave-difficulty="${difficulty}"][data-wave-stage="${stage}"]').click();window.__ember.world.aiFrozen=true`);
    await js('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
    const state=await js(`(()=>{const c=window.__ember,w=c.world,g=document.getElementById('witch-time-limit');return {difficulty:w.waveDifficulty,stage:w.waveStage,witch:w.player.witchPlayer,mode:c.mode,waveMode:w.waveMode,remaining:c.witchPlayer.timeLimit.remaining,hidden:g.hidden,display:getComputedStyle(g).display,rect:g.getBoundingClientRect().toJSON(),hudHidden:document.getElementById('hud').hidden,text:g.textContent};})()`);
    console.log(JSON.stringify(state));
    if(difficulty==='easy'&&stage===1)await writeFile(path.join(root,'qa','patch4-wave-timer.png'),(await win.webContents.capturePage()).toPNG());
    assert.equal(state.witch,true);assert.equal(state.hidden,false);assert.notEqual(state.display,'none');assert.ok(state.remaining<90);
    const timeout=await js(`(()=>{const c=window.__ember,w=c.world;w.hitstop=0;w.step(90,{move:{x:0,y:0},held:{},pressed:{},released:{}},0);return {expired:c.witchPlayer.timeLimit.expired,hp:w.player.hp,outcome:w.outcome};})()`);
    assert.equal(timeout.expired,true);assert.equal(timeout.hp,0);assert.equal(timeout.outcome,'defeat');
  }
  app.quit();
}).catch(e=>{console.error(e);app.exit(1);});
