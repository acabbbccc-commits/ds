const {app,BrowserWindow}=require('electron');
const {writeFile}=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');
app.whenReady().then(async()=>{
  const root=path.resolve(__dirname,'..');
  const win=new BrowserWindow({width:1440,height:1000,show:false,webPreferences:{offscreen:true,backgroundThrottling:false,partition:'patch4-wave-timer-static'}});
  win.webContents.on('console-message',e=>{if(e.level==='error')console.error(e.message);});
  const js=code=>win.webContents.executeJavaScript(code,true);
  const settle=()=>js('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
  await win.loadFile(path.join(root,'index.html'));await js('new Promise(resolve=>setTimeout(resolve,500))');
  for(const difficulty of ['easy','normal','hard','extreme'])for(let stage=1;stage<=5;stage++){
    await js(`document.querySelector('[name="patch4-player"][value="witch"]').click();document.querySelector('[data-wave-difficulty="${difficulty}"][data-wave-stage="${stage}"]').click()`);
    await settle();
    const state=await js(`(()=>{const g=document.getElementById('patch4-time-limit');return {difficulty:'${difficulty}',stage:${stage},hidden:g?.hidden,display:g?getComputedStyle(g).display:'missing',text:g?.textContent,time:g?.querySelector('progress').value,hp:document.getElementById('hp-number').textContent};})()`);
    console.log(JSON.stringify(state));
    if(difficulty==='easy'&&stage===1){
      await writeFile(path.join(root,'qa','patch4-wave-timer-static.png'),(await win.webContents.capturePage()).toPNG());
      await js('new Promise(resolve=>setTimeout(resolve,1100))');
      assert.ok(await js(`document.querySelector('#patch4-time-limit progress').value<89`));
    }
    assert.equal(state.hidden,false);assert.notEqual(state.display,'none');assert.ok(state.time<90);
    await js(`dispatchEvent(new KeyboardEvent('keydown',{code:'Escape'}));dispatchEvent(new KeyboardEvent('keyup',{code:'Escape'}))`);
    await settle();await js(`document.getElementById('pause-home').click()`);await settle();
  }
  app.quit();
}).catch(e=>{console.error(e);app.exit(1);});
