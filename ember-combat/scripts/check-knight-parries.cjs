const {app, BrowserWindow} = require('electron');
const {mkdir, rename, writeFile} = require('node:fs/promises');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'qa', 'screenshots', 'parry-app');
let win;
const js = code => win.webContents.executeJavaScript(code, true);
const until = condition => js(`new Promise((resolve,reject)=>{const start=performance.now();function poll(){if(${ condition })resolve(true);else if(performance.now()-start>5000)reject(new Error('Timed out: '+${ JSON.stringify(condition) }));else requestAnimationFrame(poll);}poll();})`);
async function run() {
  const {build} = await import('vite');
  await mkdir(out, { recursive: true });
  await build({
    root,
    logLevel: 'error',
    define: { 'import.meta.env.DEV': 'true' },
    plugins: [{
        name: 'parry-qa-only',
        transform(code, id) {
          if (id.replaceAll('\\', '/').endsWith('/src/main.js')) {
            return code + `\nimport { KNIGHT_ATTACKS as qaMoves } from './data/knights.js';import { incomingParryCue as qaCue } from './combat/parry-timing.js';window.__parryQA={moves:qaMoves,cue:qaCue};`;
          }
        }
      }],
    build: {
      outDir: out,
      emptyOutDir: true
    }
  });
  await rename(path.join(out, 'game.html'), path.join(out, 'index.html'));
  win = new BrowserWindow({
    show: false,
    width: 1280,
    height: 900,
    webPreferences: {
      offscreen: true,
      backgroundThrottling: false,
      partition: 'parry-input-audit',
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  await win.loadFile(path.join(out, 'index.html'));
  await until('!!window.__parryQA&&!!window.__ember');
  await js(`(()=>{const w=window.__ember.world,step=w.step,emit=w.emit;w.step=function(dt,frame,yaw){const q=this.qa;if(q&&!q.received){const cue=window.__parryQA.cue(this),e=this.enemies[0];if(cue?.phase==='ready'&&cue.canInput){const contact=e.data.windows?e.data.windows.findIndex(v=>cue.impact>=v.windup&&cue.impact<v.windup+v.active):0;const zone=q.zone==='early'?true:q.zone==='middle'?cue.remaining<.19&&cue.remaining>.12:cue.remaining<.034;if(contact===q.contact&&zone){q.hold=true;q.cue={...cue};}}if(q.hold){if(frame.pressed.parry){q.received=true;q.hold=false;}else return false;}}return step.call(this,dt,frame,yaw);};w.emit=function(type,a,extra){if(this.qa&&['parry','hit','block'].includes(type))this.qa.events.push({type,id:a?.id,...extra});return emit.call(this,type,a,extra);};})()`);
  const moves = await js(`Object.entries(window.__parryQA.moves).flatMap(([type,moves])=>Object.entries(moves).map(([id,m])=>({type,id,excluded:!!(m.unparryable||m.parryStance||m.switchToMelee),contacts:m.sequence?.length||1})))`);
  const results = [];
  for (const move of moves) {
    if (move.excluded) {
      results.push({
        ...move,
        result: 'excluded: no parry cue'
      });
      continue;
    }
    for (let contact = 0; contact < move.contacts; contact++) {
      for (const zone of ['early', 'middle', 'late']) {
        await js(`(()=>{const w=window.__ember.world;w.qa=null;document.getElementById('enemy-mode').value='combat';window.__ember.enemyPreview.activate(${ JSON.stringify(move.type) });w.enemyDrill=null;w.aiFrozen=true;w.timeScale=4;const e=w.enemies[0],p=w.player;e.x=e.z=0;e.angle=0;p.x=${ move.id === 'tripleSlash' ? 1 : 0 };p.z=${ move.id === 'charge' ? 4 : move.id === 'lunge' || move.id === 'runningSlash' ? 5.2 : move.id === 'bashThrust' ? 1.25 : move.id === 'bash' ? 1.4 : 2 };p.angle=Math.PI;p.hp=p.maxHp=30000;p.stamina=p.maxStamina=5000;p.regenDelay=100;w.lock=e;w.startKnightAttack(e,${ JSON.stringify(move.id) });w.qa={contact:${ contact },zone:${ JSON.stringify(zone) },events:[],hold:false,received:false};})()`);
        win.webContents.sendInputEvent({
          type: 'keyDown',
          keyCode: 'Q'
        });
        await until('window.__ember.world.qa.hold');
        const phase = await js(`(()=>{window.__ember.hud.parryGauge.update(window.__ember.world,true);return document.getElementById('parry-gauge').dataset.phase;})()`);
        win.webContents.sendInputEvent({
          type: 'keyDown',
          keyCode: 'R'
        });
        win.webContents.sendInputEvent({
          type: 'keyUp',
          keyCode: 'R'
        });
        await until('window.__ember.world.qa.received&&window.__ember.world.qa.events.some(e=>e.type==="parry"||e.type==="hit")');
        const outcome = await js(`(()=>{const q=window.__ember.world.qa;return {phase:${ JSON.stringify(phase) },cue:q.cue,events:q.events,ok:q.events.some(e=>e.type==='parry'&&e.id===window.__ember.world.player.id)&&!q.events.some(e=>e.type==='hit')};})()`);
        win.webContents.sendInputEvent({
          type: 'keyUp',
          keyCode: 'Q'
        });
        results.push({
          type: move.type,
          id: move.id,
          contact: contact + 1,
          zone,
          ...outcome
        });
        if (!outcome.ok) {
          console.log('FAILED', move.type, move.id, contact, zone);
        }
      }
    }
    console.log('checked', move.type, move.id);
  }
  for (const move of moves.filter(m => m.excluded)) {
    const ok = await js(`(()=>{const w=window.__ember.world;w.qa=null;w.reset({mode:'knight',knightVariant:${ JSON.stringify(move.type) }});w.aiFrozen=true;const e=w.enemies[0];e.x=e.z=0;w.player.x=0;w.player.z=1.25;w.player.angle=Math.PI;w.player.hp=w.player.maxHp=30000;w.player.stamina=5000;w.startKnightAttack(e,${ JSON.stringify(move.id) });const duration=e.duration;for(let t=0;t<duration+.1;t+=1/120){if(window.__parryQA.cue(w))return false;w.step(1/120,{move:{x:0,y:0},held:{},pressed:{},released:{}});}return true;})()`);
    if (!ok) {
      results.push({
        ...move,
        ok: false,
        result: 'false cue for excluded action'
      });
    }
  }
  const evidence = {
    engine: process.versions.chrome,
    method: 'isolated Chromium, actual Q/R key events through normal Input and 120Hz combat; simulation held at each tested orange edge until key receipt',
    patterns: moves.length,
    tested: results.filter(r => !r.excluded).length,
    failures: results.filter(r => r.ok === false).length,
    results
  };
  await writeFile(path.join(root, 'qa', 'knight-parry-browser-evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
  console.log(JSON.stringify({
    patterns: evidence.patterns,
    tested: evidence.tested,
    failures: evidence.failures
  }));
  if (evidence.failures) {
    throw new Error('Parry inputs failed');
  }
}
app.whenReady().then(run).then(() => app.exit(0)).catch(e => {
  console.error(e);
  app.exit(1);
});
