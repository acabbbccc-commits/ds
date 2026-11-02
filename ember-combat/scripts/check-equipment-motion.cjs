const {app, BrowserWindow} = require('electron');
const {mkdir, writeFile, rename, readFile, readdir} = require('node:fs/promises');
const path = require('node:path');
const {gzipSync} = require('node:zlib');
const {createHash} = require('node:crypto');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'qa/equipment-motion');
const buildDir = path.join(out, 'app');
const middleOnly = process.argv.includes('--middle');
const exactOnly = process.argv.includes('--exact');
const nativeOnly = middleOnly || exactOnly || process.argv.includes('--native');
const skipNative = process.argv.includes('--static');
let win;
const js = code => win.webContents.executeJavaScript(code, true);
const until = condition => js(`new Promise((resolve,reject)=>{let started=performance.now();function poll(){if(${ condition })resolve(true);else if(performance.now()-started>8000)reject(new Error('Timed out '+${ JSON.stringify(condition) }));else requestAnimationFrame(poll);}poll();})`);
async function nativeCase(c, zone, repeat, realtime, requestedFrameRate = 60, lock = false) {
  win.webContents.setFrameRate(requestedFrameRate);
  await js(`window.__equipmentFrameRate=${ requestedFrameRate }`);
  await js(`window.__equipmentQA.inputCase(${ JSON.stringify(c) },${ JSON.stringify(zone) },${ realtime },${ lock })`);
  try {
    await until('window.__ember.world.qaInput.signal');
  } catch (error) {
    const state = await js('({qa:window.__ember.world.qaInput,actors:[window.__ember.world.player,...window.__ember.world.enemies].map(a=>({id:a.id,state:a.state,time:a.time,x:a.x,z:a.z,angle:a.angle,hp:a.hp}))})');
    await writeFile(path.join(out, 'browser-input-failure.json'), JSON.stringify({
      case: c,
      zone,
      repeat,
      realtime,
      requestedFrameRate,
      error: error.message,
      state
    }, null, 2));
    throw error;
  }
  const displayedPhase = await js('(()=>{const w=window.__ember.world,q=w.qaInput;q.dispatchAt=performance.now();q.latestValidInput=(q.cue?.impact??q.physicalImpact)-q.parryBounds.start-(q.receiverPlayer?0:1/120);return document.getElementById(\'parry-gauge\').dataset.phase;})()');
  win.webContents.sendInputEvent({
    type: 'keyDown',
    keyCode: 'R'
  });
  win.webContents.sendInputEvent({
    type: 'keyUp',
    keyCode: 'R'
  });
  await until('window.__ember.world.qaInput.done&&!!window.__ember.world.qaInput.received');
  const q = await js(`(()=>{const q=window.__ember.world.qaInput;return {...q,events:[...q.events],contacts:[...q.contacts]};})()`);
  const actual = q.events.some(e => e.type === 'parry' && e.id === q.receiverId);
  const contact = q.contacts[0];
  const receivedInWindow = contact?.parryState === 'parry' && contact.parryTime >= q.parryBounds.start && contact.parryTime < q.parryBounds.end;
  const ok = receivedInWindow && !!q.received && q.unexpectedInputs === 0 && actual === c.parryable && (!c.parryable || !q.receiverPlayer || displayedPhase === 'ready');
  return {
    ...c,
    zone,
    repeat,
    realtime,
    requestedFrameRate,
    lock,
    displayedPhase,
    receivedInWindow,
    latePacket: q.appliedActorTime > q.latestValidInput + 1e-8,
    expected: c.parryable,
    actual,
    ok,
    trials: 1,
    ...q
  };
}
async function realTimeCase(c) {
  const invalidAttempts = [];
  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await nativeCase(c, 'early', 1, true);
    if (row.ok) {
      return {
        ...row,
        invalidAttempts
      };
    }
    if (row.receivedInWindow || !row.latePacket) {
      return {
        ...row,
        invalidAttempts
      };
    }
    invalidAttempts.push(row);
    console.log('Invalid realtime input timing, retrying', c.key);
  }
  return {
    ...invalidAttempts.at(-1),
    invalidAttempts
  };
}
async function exactNativeCase(c, boundary, elapsed, repeat) {
  const requestedFrameRate = [30, 60, 144][repeat - 1];
  win.webContents.setFrameRate(requestedFrameRate);
  await js(`window.__equipmentFrameRate=${ requestedFrameRate };window.__equipmentQA.inputBoundaryCase(${ JSON.stringify(c) },${ elapsed })`);
  await js('window.__ember.world.qaInput.dispatchAt=performance.now()');
  win.webContents.sendInputEvent({
    type: 'keyDown',
    keyCode: 'R'
  });
  win.webContents.sendInputEvent({
    type: 'keyUp',
    keyCode: 'R'
  });
  await until('window.__ember.world.qaInput.done&&!!window.__ember.world.qaInput.received');
  const q = await js('({...window.__ember.world.qaInput})');
  const contact = q.contacts[0];
  const expected = c.parryable && elapsed >= q.parryBounds.start && elapsed < q.parryBounds.end;
  const actual = q.events.some(e => e.type === 'parry' && e.id === q.receiverId);
  const ok = !!q.received && q.keyEvent?.trusted === true && q.unexpectedInputs === 0 && contact?.parryTime === elapsed && contact?.stage === c.stage && actual === expected;
  return {
    ...c,
    boundary,
    repeat,
    requestedFrameRate,
    expected,
    actual,
    ok,
    trials: 1,
    ...q
  };
}
async function run() {
  await mkdir(out, { recursive: true });
  await mkdir(path.join(out, 'images'), { recursive: true });
  const pacing = `let equipmentNextFrame,equipmentRate,equipmentPreviousFrame,equipmentPreviousCase;
    window.__equipmentFrame=callback=>requestAnimationFrame(function paced(now){
      const rate=window.__equipmentFrameRate||60,period=1000/rate;
      if(equipmentRate!==rate){equipmentRate=rate;equipmentNextFrame=now;}
      if(now+.25<equipmentNextFrame){requestAnimationFrame(paced);return;}
      equipmentNextFrame+=period;if(equipmentNextFrame<now-period)equipmentNextFrame=now+period;
      const q=window.__ember?.world.qaInput;
      if(q&&q===equipmentPreviousCase&&q.frameIntervals.length<180)q.frameIntervals.push(now-equipmentPreviousFrame);
      equipmentPreviousFrame=now;equipmentPreviousCase=q;callback(now);
    });\n`;
  const {build} = await import('vite');
  await build({
    root,
    logLevel: 'error',
    define: { 'import.meta.env.DEV': 'true' },
    plugins: [{
        name: 'equipment-qa-only',
        transform(code, id) {
          if (id.replaceAll('\\', '/').endsWith('/src/main.js')) {
            return pacing + code.replaceAll('requestAnimationFrame(loop)', 'window.__equipmentFrame(loop)') + `\nimport {installEquipmentQA} from '../scripts/equipment-browser-module.mjs';window.__equipmentQA=installEquipmentQA(window.__ember);`;
          }
        }
      }],
    build: {
      outDir: buildDir,
      emptyOutDir: true
    }
  });
  await rename(path.join(buildDir, 'game.html'), path.join(buildDir, 'index.html'));
  win = new BrowserWindow({
    show: false,
    width: 1440,
    height: 1000,
    webPreferences: {
      offscreen: true,
      backgroundThrottling: false,
      partition: 'equipment-motion-audit',
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  const errors = [];
  win.webContents.on('console-message', event => {
    if (event.level === 'error' && !event.message.includes('装備・技設定エラー')) {
      errors.push(event.message);
    }
  });
  await win.loadFile(path.join(buildDir, 'index.html'));
  await until('!!window.__equipmentQA');
  const meta = await js(`({cases:window.__equipmentQA.cases,weapons:window.__equipmentQA.weapons,armors:window.__equipmentQA.armors,rangeChanges:window.__equipmentQA.rangeChanges,parryBounds:window.__equipmentQA.parryBounds})`);
  await writeFile(path.join(out, 'expected-cases.json'), JSON.stringify(meta, null, 2));
  const hash = createHash('sha256');
  async function hashDir(dir) {
    for (const name of (await readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      const file = path.join(dir, name.name);
      if (name.isDirectory()) {
        await hashDir(file);
      } else {
        hash.update(path.relative(root, file));
        hash.update(await readFile(file));
      }
    }
  }
  await hashDir(path.join(root, 'src'));
  const engine = {
    sourceHash: hash.digest('hex'),
    electron: process.versions.electron,
    chromium: process.versions.chrome,
    node: process.versions.node,
    inputDevice: 'native keyboard; hardware gamepads suppressed in QA bundle only',
    simulationHz: 120,
    framePacing: 'QA-only RAF gate on main loop; frameIntervals measure actual main-loop render callbacks. Fixed 120Hz simulation and production parry bounds unchanged.',
    normalBrowser: 'Brave UI evidence is recorded separately in normal-browser/'
  };
  if (!nativeOnly) {
    const checks = {
      engine,
      weapons: [],
      shields: await js('window.__equipmentQA.shields()'),
      enemies: await js('window.__equipmentQA.enemies()'),
      sheets: [],
      states: []
    };
    for (const weaponId of meta.weapons) {
      const audit = await js(`window.__equipmentQA.audit({weaponId:${ JSON.stringify(weaponId) }})`);
      checks.weapons.push({
        weaponId,
        ...audit
      });
      checks.states.push(...await js(`window.__equipmentQA.states(${ JSON.stringify(weaponId) })`));
      for (const armorId of meta.armors) {
        const sheet = await js(`window.__equipmentQA.sheet(${ JSON.stringify(weaponId) },${ JSON.stringify(armorId) })`);
        const filename = `${ weaponId }-${ armorId }.png`;
        await writeFile(path.join(out, 'images', filename), Buffer.from(sheet.image.split(',')[1], 'base64'));
        delete sheet.image;
        sheet.evidence = `images/${ filename }`;
        checks.sheets.push(sheet);
      }
      console.log('Rendered and audited', weaponId);
    }
    const failures = [
      ...checks.shields,
      ...checks.enemies,
      ...checks.sheets,
      ...checks.states
    ].filter(c => !c.ok);
    checks.faults = await js('window.__equipmentQA.faults()');
    failures.push(...checks.faults.filter(c => !c.ok));
    await js('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
    await writeFile(path.join(out, 'images', 'equipment-error.png'), (await win.webContents.capturePage()).toPNG());
    await js('document.getElementById(\'equipment-error-panel\').hidden=true');
    checks.failures = failures;
    checks.consoleErrors = errors;
    const json = JSON.stringify(checks, null, 2);
    await writeFile(path.join(out, 'browser-static.json'), json);
    await writeFile(path.join(out, 'browser-static.json.gz'), gzipSync(json));
    await js(`window.__ember.equipmentLab.open();document.getElementById('equipment-weapon').value='blackKnightSword';document.getElementById('equipment-weapon').dispatchEvent(new Event('change'));document.getElementById('equipment-armor').value='blackKnight';document.getElementById('equipment-armor').dispatchEvent(new Event('change'));document.getElementById('equipment-execute').click();`);
    await js('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
    await writeFile(path.join(out, 'images', 'equipment-lab.png'), (await win.webContents.capturePage()).toPNG());
    await js('window.__ember.world.player.time=4.29;window.__ember.equipmentLab.update();');
    const stageStatus = await js('document.getElementById(\'equipment-status\').textContent');
    await js('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
    await writeFile(path.join(out, 'images', 'equipment-lab-stage4.png'), (await win.webContents.capturePage()).toPNG());
    await js('window.__ember.equipmentLab.execute(\'blackKnight.combo\')');
    const refusalStatus = await js('document.getElementById(\'equipment-status\').textContent');
    const labels = {
      engine,
      stageStatus,
      refusalStatus,
      ok: stageStatus.includes('blackKnight.thrust') && stageStatus.includes('第4段') && refusalStatus.includes('実行不可')
    };
    await writeFile(path.join(out, 'browser-ui.json'), JSON.stringify(labels, null, 2));
    if (!labels.ok) {
      throw new Error('Equipment UI phase/rejection label mismatch');
    }
    if (failures.length || errors.length) {
      throw new Error(`Static browser failures ${ failures.length }, console errors ${ errors.length }`);
    }
  }
  if (!skipNative) {
    for (const weaponId of meta.weapons) {
      if (process.argv.includes('--smoke') && weaponId !== 'sword') {
        continue;
      }
      const cases = meta.cases.filter(c => c.weaponId === weaponId);
      const results = [];
      if (exactOnly) {
        const p = meta.parryBounds;
        const bounds = [
          [
            'beforeStart',
            p.start - 1e-7
          ],
          [
            'start',
            p.start
          ],
          [
            'afterStart',
            p.start + 1e-7
          ],
          [
            'middle',
            (p.start + p.end) / 2
          ],
          [
            'beforeEnd',
            p.end - 1e-7
          ],
          [
            'end',
            p.end
          ],
          [
            'afterEnd',
            p.end + 1e-7
          ]
        ];
        for (const c of cases) {
          for (const [boundary, elapsed] of bounds) {
            for (let repeat = 1; repeat <= 3; repeat++) {
              const row = await exactNativeCase(c, boundary, elapsed, repeat);
              results.push(row);
              if (!row.ok) {
                await writeFile(path.join(out, 'browser-exact-failure.json'), JSON.stringify(row, null, 2));
                throw new Error(`Native exact boundary failed: ${ c.key }/${ boundary }`);
              }
            }
          }
        }
        await writeFile(path.join(out, `browser-input-exact-${ weaponId }.json`), JSON.stringify({
          engine,
          weaponId,
          method: 'Native trusted R through production Input/controls/startParry. Contact-phase fixture held until receipt, receiver advanced by production updateActor(elapsed), selected attacker updateActor(0) dispatches attackTouches/hit. No assignment of parry time, flags or outcomes. Whole-attack 1x and fixed-tick inputs are recorded separately.',
          results,
          failures: results.filter(r => !r.ok)
        }, null, 2));
        console.log('Exact native inputs', weaponId, results.length, 'failures', results.filter(r => !r.ok).length);
        continue;
      }
      for (const c of cases) {
        for (const zone of middleOnly ? ['middle'] : ['early', 'late']) {
          for (let repeat = 1; repeat <= 3; repeat++) {
            results.push(await nativeCase(c, zone, repeat, false, [30, 60, 144][repeat - 1], middleOnly && repeat > 1));
            if (results.length % 50 === 0) {
              console.log('Input progress', weaponId, results.length);
            }
          }
        }
      }
      const moves = [...new Map(cases.map(c => [
          `${ c.actor }/${ c.moveId }/${ c.hands }`,
          c
        ])).values()];
      if (!middleOnly) {
        for (const c of moves) {
          results.push(await realTimeCase(c));
        }
      }
      const evidence = {
        engine,
        weaponId,
        method: 'native R key events through Input; each boundary repeated at requested 30/60/144 fps (actual frame intervals recorded), held until receipt, then playback 8x; realtime runs at 1x/60 fps without hold; production parry/contact methods',
        results,
        failures: results.filter(r => !r.ok)
      };
      await writeFile(path.join(out, `browser-input-${ middleOnly ? 'middle-' : '' }${ weaponId }.json`), JSON.stringify(evidence, null, 2));
      console.log('Native inputs', weaponId, results.length, 'failures', evidence.failures.length);
      if (evidence.failures.length) {
        throw new Error(`Input failures: ${ weaponId }`);
      }
    }
  }
  console.log('Equipment browser verification finished');
}
app.whenReady().then(run).then(() => app.exit(0)).catch(error => {
  console.error(error);
  app.exit(1);
});
