const { app, BrowserWindow } = require('electron');
const { mkdir, writeFile, rename } = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'qa/screenshots/critical');
const fps = 60;
const frames = 192;
const frameDir = path.join(out, 'frames-v2');
const captureFrames = [0, 30, 55, 61, 62, 64, 66, 68, 80, 112, 140, 191];
let win;
const errors = [];
const js = code => win.webContents.executeJavaScript(code, true);
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function run() {
  await mkdir(frameDir, { recursive: true });
  const { build } = await import('vite');
  const buildDir = path.join(out, 'app');
  await build({ root, logLevel: 'error', define: { 'import.meta.env.DEV': 'true' }, build: { outDir: buildDir, emptyOutDir: true } });
  await rename(path.join(buildDir, 'game.html'), path.join(buildDir, 'index.html'));
  win = new BrowserWindow({ show: false, width: 1280, height: 720, webPreferences: { offscreen: true, backgroundThrottling: false, partition: 'critical-presentation', sandbox: true, contextIsolation: true } });
  win.webContents.on('console-message', event => {
    if (event.level === 'error' && !/fonts.googleapis|ERR_BLOCKED_BY_CLIENT/.test(event.message)) errors.push(event.message);
  });
  win.webContents.session.webRequest.onBeforeRequest({ urls: ['https://fonts.googleapis.com/*', 'https://fonts.gstatic.com/*'] }, (_details, callback) => callback({ cancel: true }));
  await win.loadFile(path.join(buildDir, 'index.html'));
  await js('window.__ember.start();window.requestAnimationFrame=()=>0;void 0;');
  await wait(100);
  const results = [];
  const scenarios = [
    { name: 'riposte', encounter: 'soldier-solo', kind: 'riposte', video: true },
    { name: 'backstab', encounter: 'soldier-solo', kind: 'backstab' },
    { name: 'black-knight', encounter: 'blackKnight', kind: 'riposte' },
    { name: 'heavy-knight', encounter: 'heavyMace', kind: 'riposte' }
  ];
  for (const scenario of scenarios) {
    await js(`(()=>{
      const a=window.__ember,w=a.world,s=a.scene;
      w.reset({encounter:${JSON.stringify(scenario.encounter)},weapon:'sword'});
      w.aiFrozen=true;
      const p=w.player,e=w.enemies[0];
      Object.assign(e,{x:0,z:0,y:0,angle:${scenario.kind === 'backstab' ? 'Math.PI' : '0'},hp:9999,maxHp:9999});
      Object.assign(p,{x:0,z:1.05,y:0,angle:Math.PI});
      w.lock=e;s.bind(w);a.hud.reset(w);
      for(let i=0;i<180;i++)s.cameraRig.update(1/60,i/60,w);
      w.drainEvents();
      if(${JSON.stringify(scenario.kind)}==='riposte') w.setState(e,'parried',2.6,{parriedBy:p.id});
      w.startCritical(p,e,${JSON.stringify(scenario.kind)});
      for(const event of w.drainEvents())s.event(event);
    })()`);
    const samples = [];
    const timeline = [];
    let hits = 0;
    for (let frame = 0; frame < frames; frame++) {
      const state = await js(`(()=>{
        const a=window.__ember,w=a.world,s=a.scene;
        let hits=0;
        for(let i=0;i<2;i++){
          w.step(1/120);
          for(const event of w.drainEvents()){
            if(event.type==='hit'&&event.critical)hits++;
            s.event(event);a.hud.event(event,w,s);
          }
        }
        s.update(1/${fps},w.clock,null);a.hud.update(1/${fps},w,s,true);
        const playerSize=Math.abs(s.project(w.player,.6).y-s.project(w.player,1.6).y);
        const popup=document.querySelector('.damage-number.critical')?.getBoundingClientRect();
        return {frame:${frame},time:w.player.time,state:w.player.state,position:s.camera.position.toArray(),fov:s.camera.fov,distance:s.cameraRig.distance,yaw:s.cameraRig.yaw,impactAge:s.cameraRig.impactAge,playerSize,hits,particles:s.fx.particles.length,popup:popup?{x:popup.x,y:popup.y,right:popup.right,bottom:popup.bottom}:null};
      })()`);
      timeline.push(state);
      hits += state.hits;
      assert.ok(state.position.every(Number.isFinite));
      if (state.popup) {
        assert.ok(state.popup.x >= 0 && state.popup.right <= 1280, 'damage number stays horizontally visible');
        assert.ok(state.popup.y >= 0 && state.popup.bottom <= 720, 'damage number stays vertically visible');
      }
      if (scenario.video || captureFrames.includes(frame)) {
        await wait(20);
        const picture = await win.webContents.capturePage();
        if (scenario.video) await writeFile(path.join(frameDir, `${String(frame).padStart(3, '0')}.png`), picture.toPNG());
        if (captureFrames.includes(frame)) {
          await writeFile(path.join(out, `${scenario.name}-${frame}.png`), picture.toPNG());
          samples.push(state);
        }
      }
    }
    assert.equal(hits, 1, `${scenario.name}: exactly one critical hit`);
    assert.ok(Math.abs(samples.at(-1).fov - 48) < 0.02);
    const contact = timeline.findIndex(frame => frame.hits > 0);
    const before = timeline[contact - 1];
    const peak = timeline[contact + 5];
    const zoomRatio = peak.playerSize / before.playerSize;
    assert.ok(zoomRatio > 2, `${scenario.name}: ${zoomRatio}x impact zoom`);
    assert.ok(before.fov - peak.fov > 13, `${scenario.name}: contact lens change`);
    assert.ok(before.distance - peak.distance > 1.6, `${scenario.name}: contact dolly`);
    results.push({ ...scenario, hits, zoomRatio, contactFrame: contact, samples, impactFrames: timeline.slice(contact - 3, contact + 10) });
    console.log(`Rendered ${scenario.name}: ${zoomRatio.toFixed(2)}x impact zoom in 85ms, lens restored`);
  }
  assert.deepEqual(errors, []);
  await writeFile(path.join(root, 'qa/critical-presentation.json'), JSON.stringify({ reference: 'reference/output.mp4 0-2s', fps, scenarios: results, errors }, null, 2));
}

app.whenReady().then(run).then(() => app.exit(0)).catch(error => {
  console.error(error);
  app.exit(1);
});
