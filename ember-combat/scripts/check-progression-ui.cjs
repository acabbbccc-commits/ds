const {app, BrowserWindow} = require('electron');
const {mkdir, writeFile, rename} = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'qa', 'screenshots');
let win;
const errors = [];
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const js = code => win.webContents.executeJavaScript(code, true);
async function settle() {
  await js('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
}
async function shot(name) {
  await settle();
  await writeFile(path.join(out, `progression-${ name }.png`), (await win.webContents.capturePage()).toPNG());
}
async function click(selector) {
  await js(`document.querySelector(${ JSON.stringify(selector) }).click()`);
  await settle();
}
async function select(id, value) {
  await js(`document.getElementById(${ JSON.stringify(id) }).value=${ JSON.stringify(value) };document.getElementById(${ JSON.stringify(id) }).dispatchEvent(new Event('change'));`);
  await settle();
}
async function key(keyCode) {
  win.webContents.sendInputEvent({
    type: 'keyDown',
    keyCode
  });
  win.webContents.sendInputEvent({
    type: 'keyUp',
    keyCode
  });
  await settle();
}
async function result() {
  for (let i = 0; i < 100; i++) {
    if (await js('window.__ember.mode==="result"')) {
      return;
    }
    await wait(50);
  }
  throw Error('Result screen timed out');
}
async function run() {
  await mkdir(out, { recursive: true });
  const {build} = await import('vite');
  const qaBuild = path.join(out, 'progression-app');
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
      partition: 'progression-ui-check',
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true
    }
  });
  win.webContents.on('console-message', event => {
    if (event.level === 'error' && !/fonts.googleapis|ERR_BLOCKED_BY_CLIENT/.test(event.message)) {
      errors.push(event.message);
    }
  });
  win.webContents.session.webRequest.onBeforeRequest({ urls: ['https://fonts.googleapis.com/*', 'https://fonts.gstatic.com/*'] }, (_details, callback) => callback({ cancel: true }));
  await win.loadFile(path.join(qaBuild, 'index.html'));
  await settle();
  assert.equal(await js('window.__ember.progression.data.souls'), 0);
  await shot('title');
  await click('#progression-button');
  assert.equal(await js('document.getElementById("progression-dialog").open'), true);
  assert.equal(await js('document.getElementById("level-confirm").disabled'), true);
  await click('[data-progress-tab="shop"]');
  assert.equal(await js('document.querySelector("[data-buy-armor=havel]").disabled'), true);
  await key('Escape');
  assert.equal(await js('window.__ember.mode'), 'title');
  await click('#start-button');
  await js('(()=>{const w=window.__ember.world;w.aiFrozen=true;w.flasks=0;for(const k in w.itemCounts)w.itemCounts[k]=0;const e=w.enemies[0];e.hp=0;w.kill(e);w.player.hp=0;w.kill(w.player);})()');
  await result();
  assert.equal(await js('window.__ember.progression.data.souls'), 60);
  assert.equal(await js('document.getElementById("result-en").textContent'), 'YOU DIED');
  assert.equal(await js('window.__ember.world.player.hp===window.__ember.world.player.maxHp'), true);
  assert.equal(await js('window.__ember.world.flasks'), 5);
  assert.equal(await js('Object.values(window.__ember.world.itemCounts).every(n=>n===3)'), true);
  await shot('defeat');
  await click('#result-home');
  assert.equal(await js('document.getElementById("title-souls").textContent'), '60');
  await click('#start-button');
  await js('(()=>{const w=window.__ember.world;w.aiFrozen=true;w.player.hp=100;w.flasks=0;for(const k in w.itemCounts)w.itemCounts[k]=0;for(const e of w.enemies){e.hp=0;w.kill(e);}})()');
  await result();
  assert.equal(await js('document.getElementById("result-en").textContent'), 'VICTORY ACHIEVED');
  assert.equal(await js('window.__ember.progression.data.souls'), 140);
  assert.equal(await js('window.__ember.world.flasks'), 5);
  await shot('victory');
  await click('#result-home');
  await js('window.__ember.progression.earn(10000);window.__ember.home()');
  await click('#progression-button');
  await click('[data-attribute="vitality"][data-step="1"]');
  await click('[data-attribute="endurance"][data-step="1"]');
  await click('[data-attribute="estus"][data-step="1"]');
  assert.equal(await js('document.getElementById("level-cost").textContent'), '460');
  assert.equal(await js('window.__ember.progression.level'), 1, 'unconfirmed plan is a preview');
  await shot('level-preview');
  await click('#level-confirm');
  assert.equal(await js('window.__ember.progression.level'), 4);
  assert.equal(await js('window.__ember.world.player.maxHp'), 624);
  assert.equal(await js('window.__ember.world.player.maxStamina'), 100);
  assert.equal(await js('window.__ember.world.player.estusHeal'), 330);
  await click('[data-progress-tab="shop"]');
  await shot('shop');
  await click('[data-buy-armor="havel"]');
  assert.equal(await js('document.querySelector("[data-buy-armor=havel]").disabled'), true);
  const balance = await js('window.__ember.progression.data.souls');
  await click('[data-buy-armor="havel"]');
  assert.equal(await js('window.__ember.progression.data.souls'), balance);
  await click('[data-progress-tab="equipment"]');
  await select('armor-set-select', 'havel');
  await select('ring-select', 'havel');
  await shot('equipment-havel');
  await click('#equipment-confirm');
  assert.equal(await js('window.__ember.world.player.armorSet'), 'havel');
  assert.equal(await js('window.__ember.world.player.maxPoise'), 121);
  assert.ok(Math.abs(await js('window.__ember.world.player.load') - 110 / 1.5) < 1e-8);
  assert.equal(await js('window.__ember.progressionMenu.preview.rig.actor.armorSet'), 'havel');
  await js('document.getElementById("ring-select").focus()');
  await key('Right');
  assert.equal(await js('document.getElementById("ring-select").value'), 'favor');
  await key('Return');
  assert.equal(await js('document.activeElement.id'), 'equipment-confirm');
  await key('Return');
  assert.equal(await js('window.__ember.world.player.maxStamina'), 120);
  assert.equal(await js('window.__ember.world.player.maxHp'), 749);
  win.setContentSize(390, 844);
  await wait(120);
  await shot('mobile-equipment');
  assert.equal(await js('document.getElementById("progression-dialog").scrollWidth<=document.getElementById("progression-dialog").clientWidth'), true, 'mobile dialog must not overflow horizontally');
  await click('[data-progress-tab="level"]');
  await shot('mobile-level');
  await key('Escape');
  const saved = await js('JSON.stringify(window.__ember.progression.data)');
  await win.loadFile(path.join(qaBuild, 'index.html'));
  await settle();
  assert.equal(await js('JSON.stringify(window.__ember.progression.data)'), saved, 'reload restores progression and equipment');
  await click('#start-button');
  assert.equal(await js('window.__ember.world.player.armorSet'), 'havel');
  assert.equal(await js('window.__ember.world.player.maxHp'), 749);
  await js('window.__ember.home()');
  await click('#progression-button');
  await click('[data-progress-tab="equipment"]');
  await select('armor-set-select', 'knight');
  await select('ring-select', 'none');
  await click('#equipment-confirm');
  assert.equal(await js('window.__ember.world.player.defense'), 118);
  assert.equal(await js('window.__ember.world.player.maxPoise'), 21);
  await win.loadFile(path.join(root, 'dist', 'index.html'));
  await settle();
  await click('#progression-button');
  assert.equal(await js('document.getElementById("progression-dialog").open'), true, 'production file:// entry works');
  assert.equal(await js('document.getElementById("error").hidden'), true);
  assert.deepEqual(errors, []);
  const evidence = {
    date: '2026-10-28',
    results: 'defeat retains 60; victory raises balance to 140; both fully restore HP and consumables',
    growth: 'three attributes, 460 total souls, level 1 -> 4, persisted',
    equipment: 'Havel whole-set purchase once; 3D preview; ring changes affect stats; starter can be re-equipped',
    keyboard: 'real ArrowRight / Enter changes and confirms ring; Esc returns',
    viewports: ['1440x1000', '390x844'],
    save: 'reload restores balance, growth and equipment',
    entry: 'isolated offscreen Electron + production file://',
    consoleErrors: errors
  };
  await writeFile(path.join(root, 'qa', 'progression-ui-evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
  console.log(JSON.stringify(evidence, null, 2));
}
app.whenReady().then(run).then(() => app.exit(0)).catch(error => {
  console.error(error);
  app.exit(1);
});
