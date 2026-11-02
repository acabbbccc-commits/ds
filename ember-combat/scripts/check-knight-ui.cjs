const {app, BrowserWindow} = require('electron');
const {mkdir, writeFile, rename} = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'qa', 'screenshots');
let win;
const errors = [];
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function js(code) {
  try {
    return await win.webContents.executeJavaScript(code, true);
  } catch (error) {
    throw new Error(`QA evaluation failed: ${ code.slice(0, 220) }`, { cause: error });
  }
}
async function settle() {
  await js('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
}
async function shot(name) {
  await settle();
  await writeFile(path.join(out, `knights-${ name }.png`), (await win.webContents.capturePage()).toPNG());
}
async function change(id, value) {
  await js(`document.getElementById(${ JSON.stringify(id) }).value=${ JSON.stringify(value) };document.getElementById(${ JSON.stringify(id) }).dispatchEvent(new Event('change'));`);
  await settle();
}
async function run() {
  await mkdir(out, { recursive: true });
  const {build} = await import('vite');
  const qaBuild = path.join(out, 'knight-app');
  await build({
    root,
    logLevel: 'error',
    define: { 'import.meta.env.DEV': 'true' },
    build: {
      outDir: qaBuild,
      emptyOutDir: true
    }
  });
  await rename(path.join(qaBuild, 'game.html'), path.join(qaBuild, 'index.html'));
  win = new BrowserWindow({
    width: 1440,
    height: 1000,
    show: false,
    webPreferences: {
      offscreen: true,
      backgroundThrottling: false,
      partition: 'knight-ui-check',
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true
    }
  });
  win.webContents.on('console-message', event => {
    if (event.level === 'error' && !/fonts.googleapis|ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|ERR_BLOCKED_BY_CLIENT/.test(event.message)) {
      errors.push(event.message);
    }
  });
  win.webContents.session.webRequest.onBeforeRequest({ urls: ['https://fonts.googleapis.com/*', 'https://fonts.gstatic.com/*'] }, (_details, callback) => callback({ cancel: true }));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  await win.loadFile(path.join(qaBuild, 'index.html'));
  await settle();
  assert.equal(await js('!!window.__ember'), true, 'app must initialize');
  assert.equal(await js('document.querySelectorAll("[data-enemy-preview]").length'), 8);
  await shot('title');
  const types = await js('[...document.querySelectorAll("[data-enemy-preview]")].map(e=>e.dataset.enemyPreview)');
  let motions = 0;
  for (const type of types) {
    await js(`window.__ember.home();document.querySelector('[data-enemy-preview="${ type }"]').click();`);
    await settle();
    assert.equal(await js('window.__ember.world.enemies[0].type'), type);
    assert.equal(await js('window.__ember.world.enemyDrill.mode'), 'preview');
    assert.equal(await js('document.getElementById("enemy-preview").hidden'), false);
    await js('document.getElementById("enemy-reference-image").decode()');
    assert.ok(await js('document.getElementById("enemy-reference-image").naturalWidth>0'));
    await shot(type);
    const ids = await js('[...document.getElementById("enemy-attack").options].map(o=>o.value)');
    for (const id of ids) {
      await change('enemy-attack', id);
      await js('(()=>{window.__ember.enemyPreview.setPaused(true);const d=window.__ember.world.enemies[0].data;window.__ember.enemyPreview.previewTime=d.windup?d.windup+(d.projectile ? .15 : (d.active||0)*.45):.6;})()');
      await settle();
      const finite = await js('window.__ember.scene.rigs.every(r=>r.root.matrixWorld.elements.every(Number.isFinite))');
      assert.ok(finite, `${ type }/${ id }: finite rig`);
      if (!id.startsWith('@')) {
        assert.equal(await js('window.__ember.world.enemies[0].data.attackId'), id);
        motions++;
      }
      if (['heavySlash', 'slam', 'parryStance', 'shieldPierce', 'shot', 'greatShot', 'switchMelee'].includes(id)) {
        await shot(`${ type }-${ id }`);
      }
    }
  }
  await change('enemy-variant', 'silverSpear');
  await change('enemy-attack', 'triplePoke');
  await js('window.__ember.enemyPreview.setPaused(true);window.__ember.enemyPreview.previewTime=.75;');
  await settle();
  await js('document.getElementById("enemy-step").click()');
  await settle();
  assert.ok(Math.abs(await js('window.__ember.enemyPreview.previewTime') - (0.75 + 1 / 30)) < 1e-8);
  await change('enemy-view', '3.14');
  assert.equal(await js('window.__ember.world.enemyDrill.view'), 3.14);
  await shot('back');
  await change('enemy-attack', '@guard');
  await change('enemy-variant', 'balderCrossbow');
  assert.equal(await js('document.getElementById("enemy-attack").value'), '@idle', 'a loadout without a shield falls back to a valid posture');
  await change('enemy-variant', 'heavyMace');
  await change('enemy-region', 'sens');
  assert.equal(await js('window.__ember.world.enemies[0].maxHp'), 620);
  await change('enemy-attack', 'slam');
  await change('enemy-mode', 'repeat');
  assert.equal(await js('window.__ember.world.enemyDrill.mode'), 'repeat');
  assert.equal(await js('document.getElementById("enemy-playback").hidden'), true);
  await shot('practice');
  assert.notEqual(await js('document.activeElement.tagName'), 'SELECT', 'combat settings must release input focus');
  win.webContents.sendInputEvent({
    type: 'keyDown',
    keyCode: 'Q'
  });
  await wait(1500);
  assert.equal(await js('window.__ember.world.player.hp'), 594, 'real Q input guards the slam');
  assert.ok(await js('window.__ember.world.player.stamina<80'), 'guard must spend stamina');
  win.webContents.sendInputEvent({
    type: 'keyUp',
    keyCode: 'Q'
  });
  await change('enemy-mode', 'combat');
  assert.equal(await js('document.getElementById("enemy-attack").disabled'), true);
  await change('enemy-mode', 'preview');
  await change('enemy-variant', 'silverGreatbow');
  await change('enemy-view', '0.22');
  await js('document.getElementById("enemy-region").focus()');
  win.webContents.sendInputEvent({
    type: 'keyDown',
    keyCode: 'Escape'
  });
  win.webContents.sendInputEvent({
    type: 'keyUp',
    keyCode: 'Escape'
  });
  await settle();
  assert.equal(await js('document.getElementById("pause-dialog").open'), true, 'Esc works even from a select');
  await js('document.getElementById("resume-button").click()');
  await settle();
  win.setContentSize(390, 844);
  await wait(150);
  await shot('mobile');
  const rect = await js('(()=>{const r=document.getElementById("enemy-stage").getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom};})()');
  assert.ok(rect.w > 300 && rect.h > 170 && rect.right <= 390 && rect.x >= 0, JSON.stringify(rect));
  await js('document.getElementById("enemy-reference-toggle").click()');
  await shot('mobile-no-reference');
  await js('window.__ember.home()');
  await shot('mobile-title');
  win.setContentSize(1440, 1000);
  for (const type of types) {
    await js(`window.__ember.home();document.getElementById('loadout-button').click();document.getElementById('encounter-select').value='${ type }';document.getElementById('apply-loadout').click();`);
    await settle();
    assert.equal(await js('window.__ember.world.enemies[0].type'), type, 'normal encounter selection');
    assert.equal(await js('window.__ember.world.knightCatalogMode'), false);
  }
  await win.loadFile(path.join(root, 'dist', 'index.html'));
  await settle();
  assert.equal(await js('document.querySelectorAll("[data-enemy-preview]").length'), 8, 'file:// production entry');
  await js('document.querySelector("[data-enemy-preview=silverSpear]").click()');
  await settle();
  await js('document.getElementById("enemy-reference-image").decode()');
  assert.equal(await js('document.getElementById("enemy-preview").hidden'), false);
  await shot('file-url');
  assert.equal(await js('document.getElementById("error").hidden'), true);
  assert.deepEqual(errors, []);
  const evidence = {
    date: '2026-10-28',
    loadouts: types.length,
    motions,
    regions: 'heavyMace/sens = 620',
    step: '0.75 -> 0.783333333',
    view: 'front + back',
    viewport: '390 x 844 + 1440 x 1000',
    keyboard: 'real Q guards slam, Esc pauses with select focus',
    normalEncounters: 8,
    entry: 'isolated test build + production file://',
    consoleErrors: errors,
    render: 'isolated offscreen Electron, no existing browser control'
  };
  await writeFile(path.join(root, 'qa', 'knight-ui-evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
  console.log(JSON.stringify(evidence, null, 2));
}
app.whenReady().then(run).then(() => app.exit(0)).catch(error => {
  console.error(error);
  app.exit(1);
});
