const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const path = require('node:path');
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false } });
  try {
    win.webContents.on('console-message',(event,level,message)=>console.log(event.message || message));
    const { build } = await import('vite');
    const outDir = path.resolve(__dirname, 'estus-app');
    await build({root:path.resolve(__dirname,'..'),logLevel:'error',define:{'import.meta.env.DEV':'true'},build:{outDir,emptyOutDir:true}});
    require('node:fs').renameSync(path.join(outDir,'game.html'),path.join(outDir,'index.html'));
    await win.loadFile(path.join(outDir, 'index.html'));
    console.log(await win.webContents.executeJavaScript("JSON.stringify({error:document.getElementById('error')?.textContent,title:document.title})"));
    const result = await win.webContents.executeJavaScript(`(async () => {
      for(let i=0;i<100&&!window.__ember?.patch5;i++) await new Promise(r=>setTimeout(r,50));
      const e=window.__ember, w=e.world;
      if(!e.patch5) throw Error('patch5 not installed');
      e.start(); w.aiFrozen=true;
      const p=w.player; p.hp=1;
      w.controls({pressed:{heal:true},held:{},move:{x:0,y:0}},1/120,0);
      const started={state:p.state,flasks:w.flasks};
      w.updateActor(p,0.6); e.hud.update(0,w,e.scene,false);
      const healed={hp:p.hp,heal:p.estusHeal,flasks:document.getElementById('flasks').textContent,label:document.getElementById('flask-label').textContent};
      w.setState(p,'idle'); w.flasks=0; w.heal(p);
      const empty={state:p.state,rejected:w.events.some(x=>x.type==='actionRejected'&&x.reason==='エスト残数なし')};
      w.finished=true; w.outcome='defeat'; w.restoreAfterBattle();
      e.hud.update(0,w,e.scene,false);
      return {started,healed,empty,restored:w.flasks,remaining:['useItem','applyItem','itemCounts','itemIndex'].filter(k=>k in w),guide:document.getElementById('controls-dialog').textContent.includes('アイテム切替')};
    })()`);
    assert.deepEqual(result.started,{state:'heal',flasks:4});
    assert.equal(result.healed.hp,1+result.healed.heal);
    assert.equal(result.healed.flasks,'4');
    assert.equal(result.healed.label,'エスト瓶');
    assert.deepEqual(result.empty,{state:'idle',rejected:true});
    assert.equal(result.restored,5);
    assert.deepEqual(result.remaining,[]);
    assert.equal(result.guide,false);
    require('node:fs').writeFileSync(path.join(__dirname,'estus-only-runtime.json'),JSON.stringify(result,null,2)); console.log(JSON.stringify(result)); app.exit(0);
  } catch(error) { require('node:fs').writeFileSync(path.join(__dirname,'estus-only-runtime-error.txt'),String(error.stack)); console.error(error); app.exit(1); }
});
