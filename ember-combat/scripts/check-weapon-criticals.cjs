const { app, BrowserWindow } = require('electron');
const { mkdir, writeFile, rename } = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'qa/screenshots/weapon-criticals');
const js = code => win.webContents.executeJavaScript(code, true);
let win;

async function run() {
  await mkdir(out, { recursive: true });
  const { build } = await import('vite');
  const buildDir = path.join(out, 'app');
  await build({ root, logLevel: 'error', define: { 'import.meta.env.DEV': 'true' }, build: { outDir: buildDir, emptyOutDir: true } });
  await rename(path.join(buildDir, 'game.html'), path.join(buildDir, 'index.html'));
  win = new BrowserWindow({ show: false, width: 1000, height: 700, webPreferences: { offscreen: true, backgroundThrottling: false, sandbox: true, contextIsolation: true, partition: 'weapon-criticals' } });
  const errors = [];
  win.webContents.on('console-message', event => {
    if (event.level === 'error' && !/fonts.googleapis|ERR_BLOCKED_BY_CLIENT/.test(event.message)) errors.push(event.message);
  });
  win.webContents.session.webRequest.onBeforeRequest({ urls: ['https://fonts.googleapis.com/*', 'https://fonts.gstatic.com/*'] }, (_details, callback) => callback({ cancel: true }));
  await win.loadFile(path.join(buildDir, 'index.html'));
  await js('window.__ember.start();window.requestAnimationFrame=()=>0;void 0;');
  const weapons = ['sword', 'axe', 'curved', 'mace', 'dagger', 'spear', 'greatsword', 'blackKnightSword', 'balderSideSword', 'rapier', 'heavyKnightMace', 'heavyKnightGreatsword', 'silverKnightSword', 'silverKnightSpear'];
  const rows = [];
  for (const weapon of weapons) {
    for (const kind of ['riposte', 'backstab']) {
      for (const twoHand of [false, true]) {
        await js(`(()=>{
          const a=window.__ember,w=a.world,s=a.scene;
          w.reset({encounter:'soldier-solo',weapon:${JSON.stringify(weapon)}});w.aiFrozen=true;
          const p=w.player,e=w.enemies[0];p.twoHand=${twoHand};
          Object.assign(e,{x:0,y:0,z:0,angle:0,hp:99999,maxHp:99999});
          Object.assign(p,{x:0,y:0,z:${kind === 'backstab' ? '-1.05' : '1.05'},angle:${kind === 'backstab' ? '0' : 'Math.PI'}});
          s.bind(w);w.startCritical(p,e,${JSON.stringify(kind)});w.drainEvents();
          document.querySelectorAll('#hud,#debug,#lock-reticle').forEach(element=>element.style.visibility='hidden');
        })()`);
        const samples = [];
        let hits = 0;
        let previousFrame = -1;
        for (const frame of [37, 40, 48, 62, 86, 132, 167]) {
          const capture = frame !== 167;
          const sample = await js(`(()=>{
            const a=window.__ember,w=a.world,s=a.scene;
            let hits=0;
            for(let i=0;i<${(frame - previousFrame) * 2};i++){
              w.step(1/120);
              for(const event of w.drainEvents()){
                if(event.type==='hit'&&event.critical)hits++;
                s.event(event);
              }
            }
            if(${capture})s.update(1/60,w.clock,null);
            return {weapon:w.player.weapon,time:w.player.time,state:w.player.state,hits,fault:w.equipmentFault||null,positions:[w.player.x,w.player.y,w.player.z,w.enemies[0].x,w.enemies[0].y,w.enemies[0].z]};
          })()`);
          previousFrame = frame;
          hits += sample.hits;
          assert.equal(sample.weapon, weapon);
          assert.equal(sample.fault, null);
          assert.ok(sample.positions.every(Number.isFinite));
          if (capture) {
            samples.push(sample);
            if (!twoHand) {
              const png = await js(`(()=>{
                const s=window.__ember.scene,w=window.__ember.world;
                const middle=(w.player.z+w.enemies[0].z)/2;
                s.camera.fov=44;s.camera.position.set(${kind === 'riposte' ? '4.2' : '-4.2'},2.8,middle+4.2);
                s.camera.lookAt(0,1.05,middle);s.camera.updateProjectionMatrix();
                s.renderer.render(s.scene,s.camera);
                return s.renderer.domElement.toDataURL('image/png').split(',')[1];
              })()`);
              await writeFile(path.join(out, `${weapon}-${kind}-${frame}.png`), Buffer.from(png, 'base64'));
            }
          }
        }
        assert.equal(hits, 1, `${weapon}/${kind}/${twoHand}: exactly one hit`);
        assert.equal(await js('window.__ember.world.player.state'), 'idle');
        rows.push({ weapon, kind, twoHand, hits, samples });
      }
    }
    console.log(`Verified ${weapon}: both criticals in both grips`);
  }
  assert.deepEqual(errors, []);
  await writeFile(path.join(root, 'qa/weapon-criticals.json'), JSON.stringify({ cases: rows.length, rows, errors }, null, 2));
}

app.whenReady().then(run).then(() => app.exit(0)).catch(error => {
  console.error(error);
  app.exit(1);
});
