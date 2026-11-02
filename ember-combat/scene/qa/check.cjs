const {app, BrowserWindow} = require('electron');
const {mkdir, writeFile, rename} = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
for (const stream of [process.stdout, process.stderr]) {
  stream.on('error', error => {
    if (error.code !== 'EPIPE') throw error;
  });
}
const root = path.resolve(__dirname, '../..');
const output = path.join(__dirname, 'artifacts');
const errors = [];
const results = [];
let win;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const js = code => win.webContents.executeJavaScript(code, true);
async function settle() {
  await js('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
}
async function check(name, action) {
  await action();
  results.push(name);
  console.log(`PASS ${ name }`);
}
async function click(selector) {
  await js(`document.querySelector(${ JSON.stringify(selector) }).click()`);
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
async function until(expression) {
  for (let i = 0; i < 150; i++) {
    if (await js(expression)) {
      return;
    }
    await delay(50);
  }
  throw Error(`Timed out: ${ expression }`);
}
async function shot(name) {
  await settle();
  await writeFile(path.join(output, `${ name }.png`), (await win.webContents.capturePage()).toPNG());
}
async function battle(outcome) {
  await click('#start-button');
  await js(`(()=>{const w=window.__ember.world;w.aiFrozen=true;w.flasks=0;w.player.hp=100;
    ${ outcome === 'victory' ? 'for(const e of w.enemies){e.hp=0;w.kill(e);}' : 'w.player.hp=0;w.kill(w.player);' }
  })()`);
}
async function assertFraming() {
  const bounds = await js(`(()=>{
    const bubble=document.querySelector('.cutscene-speech').getBoundingClientRect();
    return {left:bubble.left,right:bubble.right,top:bubble.top,bottom:bubble.bottom,width:innerWidth,height:innerHeight,
      plates:[...document.querySelectorAll('#cutscene-nameplates>span')].map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};})};
  })()`);
  assert.ok(bounds.left >= 0 && bounds.right <= bounds.width, JSON.stringify(bounds));
  assert.ok(bounds.top > 0 && bounds.bottom < bounds.height - 100, JSON.stringify(bounds));
  for (const plate of bounds.plates) {
    assert.ok(plate.x >= 0 && plate.x + plate.width <= bounds.width, JSON.stringify(bounds));
    assert.ok(plate.y > bounds.bottom && plate.y + plate.height < bounds.height - 65, JSON.stringify(bounds));
  }
}
async function run() {
  await mkdir(output, { recursive: true });
  const {build} = await import('vite');
  const buildDir = path.join(output, 'app');
  await build({
    root,
    logLevel: 'error',
    define: { 'import.meta.env.DEV': 'true' },
    build: {
      outDir: buildDir,
      emptyOutDir: true
    }
  });
  await rename(path.join(buildDir, 'game.html'), path.join(buildDir, 'index.html'));
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    show: false,
    webPreferences: {
      offscreen: true,
      backgroundThrottling: false,
      partition: `cutscene-qa-${ Date.now() }`,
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
  win.webContents.on('render-process-gone', (_event, details) => errors.push(`Renderer exited: ${ details.reason }`));
  win.webContents.session.webRequest.onBeforeRequest({ urls: ['https://fonts.googleapis.com/*', 'https://fonts.gstatic.com/*'] }, (_details, callback) => callback({ cancel: true }));
  await win.loadFile(path.join(buildDir, 'index.html'));
  await settle();
  await check('file:// title has six independently selectable scenes', async () => {
    assert.equal(await js('location.protocol'), 'file:');
    assert.equal(await js('document.querySelectorAll("[data-cutscene-id]").length'), 6);
    await shot('title');
    await key('Down');
    assert.equal(await js('document.activeElement.dataset.cutsceneId'), 'soldier-after-battle');
    await key('Down');
    assert.equal(await js('document.activeElement.dataset.cutsceneId'), 'soldier-crossroads');
    await key('Return');
    assert.equal(await js('window.emberCutscenes.state.id'), 'soldier-crossroads');
    assert.equal(await js('window.emberCutscenes.state.index'), 0);
    assert.equal(await js('window.__ember.mode'), 'cutscene');
    await assertFraming();
    await shot('crossroads-player');
  });
  await check('combat stays frozen and gameplay keys cannot move or damage the cast', async () => {
    const before = await js('JSON.stringify({clock:__ember.world.clock,hp:__ember.world.player.hp,x:__ember.world.player.x,z:__ember.world.player.z,souls:__ember.progression.data.souls})');
    for (const keyCode of ['W', 'J', 'K', 'E', 'Tab']) {
      await key(keyCode);
    }
    await delay(180);
    const after = await js('JSON.stringify({clock:__ember.world.clock,hp:__ember.world.player.hp,x:__ember.world.player.x,z:__ember.world.player.z,souls:__ember.progression.data.souls})');
    assert.equal(after, before);
    assert.equal(await js('window.emberCutscenes.state.index'), 0);
    await key('Tab');
  });
  await check('real confirm advances one line, repeat is ignored, last line waits', async () => {
    await key('Return');
    assert.equal(await js('window.emberCutscenes.state.index'), 1);
    assert.equal(await js('document.querySelector(".cutscene-speech").dataset.speaker'), 'soldier');
    await shot('crossroads-soldier');
    await js('document.activeElement.dispatchEvent(new KeyboardEvent("keydown",{code:"Enter",repeat:true,bubbles:true,cancelable:true}))');
    await settle();
    assert.equal(await js('window.emberCutscenes.state.index'), 1);
    await key('Space');
    assert.equal(await js('window.emberCutscenes.state.index'), 2);
    await key('Return');
    assert.equal(await js('window.emberCutscenes.state.index'), 3);
    await delay(200);
    assert.equal(await js('window.emberCutscenes.active'), true);
    await key('Return');
    assert.equal(await js('window.emberCutscenes.active'), false);
    assert.equal(await js('window.__ember.mode'), 'title');
  });
  await check('the other scene, cancellation, replay, and narrow viewports work', async () => {
    await click('[data-cutscene-id="soldier-after-battle"]');
    assert.equal(await js('window.emberCutscenes.state.id'), 'soldier-after-battle');
    await shot('after-battle-player');
    await key('Return');
    await shot('after-battle-soldier');
    for (const [width, height, label] of [[390,844,'portrait'], [960,540,'small-landscape']]) {
      win.setContentSize(width, height);
      await settle();
      await assertFraming();
      await shot(label);
    }
    win.setContentSize(1440, 900);
    await key('Escape');
    assert.equal(await js('window.__ember.mode'), 'title');
    await click('[data-cutscene-id="soldier-after-battle"]');
    assert.equal(await js('window.emberCutscenes.state.index'), 0);
    await key('Escape');
  });
  await check('scene 4 kneels, stands and warps before the final line, then player exits', async () => {
    await click('[data-cutscene-id="witch-temple"]');
    assert.equal(await js('window.emberCutscenes.state.total'), 9);
    await assertFraming();
    await shot('witch-kneeling');
    for (let i = 0; i < 7; i++) await click('#cutscene-next');
    assert.equal(await js('document.querySelector("#cutscene-text").textContent'), '神殿で待っているぞ');
    await click('#cutscene-next');
    assert.equal(await js('document.querySelector("#cutscene-next").disabled'), true);
    await delay(1550);
    await shot('witch-standing-magic');
    await until('!document.querySelector("#cutscene-next").disabled');
    assert.equal(await js('document.querySelector("#cutscene-text").textContent'), 'いま助けに行くぞ');
    assert.equal(await js(`document.querySelector('#cutscene-nameplates [data-character="witch"]').style.visibility`), 'hidden');
    await shot('witch-gone');
    await click('#cutscene-next');
    await delay(1500);
    await shot('player-leaving-temple');
    await until('!window.emberCutscenes.active');
    assert.equal(await js('window.__ember.mode'), 'title');
    await click('[data-cutscene-id="witch-temple"]');
    assert.equal(await js('window.emberCutscenes.state.index'), 0);
    await key('Escape');
  });
  await check('scene 5 dialogue ends with player departure and returns to title', async () => {
    await click('[data-cutscene-id="black-knight-world"]');
    assert.equal(await js('window.emberCutscenes.state.total'), 10);
    await shot('scene5-kneeling');
    for (let i = 0; i < 9; i++) await click('#cutscene-next');
    assert.equal(await js('document.querySelector("#cutscene-text").textContent'), 'まだ間に合うはずだ');
    await click('#cutscene-next');
    assert.equal(await js('document.querySelector("#cutscene-next").disabled'), true);
    await delay(1600);
    await shot('scene5-player-leaving');
    await until('!window.emberCutscenes.active');
    assert.equal(await js('window.__ember.mode'), 'title');
  });
  await check('standard gamepad navigation and held confirm cannot skip the first line', async () => {
    await delay(350);
    await js(`(()=>{
      const pad={id:'Cutscene QA',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
      window.qaPad=pad;navigator.getGamepads=()=>[pad];
      document.getElementById('start-button').focus();pad.buttons[13]={pressed:true,value:1};
    })()`);
    await settle();
    await js('qaPad.buttons[13]={pressed:false,value:0}');
    await settle();
    assert.equal(await js('document.activeElement.dataset.cutsceneId'), 'soldier-after-battle');
    await js('qaPad.buttons[0]={pressed:true,value:1}');
    await settle();
    assert.equal(await js('window.emberCutscenes.state.index'), 0);
    await delay(160);
    assert.equal(await js('window.emberCutscenes.state.index'), 0);
    await js('qaPad.buttons[0]={pressed:false,value:0}');
    await settle();
    await js('qaPad.buttons[0]={pressed:true,value:1}');
    await settle();
    assert.equal(await js('window.emberCutscenes.state.index'), 1);
    await delay(100);
    assert.equal(await js('window.emberCutscenes.state.index'), 1);
    await js('qaPad.buttons[0]={pressed:false,value:0}');
    await settle();
    await js('qaPad.buttons[1]={pressed:true,value:1}');
    await settle();
    assert.equal(await js('window.__ember.mode'), 'title');
    await js('qaPad.buttons[1]={pressed:false,value:0};navigator.getGamepads=()=>[];void 0');
    await settle();
  });
  await check('default victory goes directly to result without a cutscene', async () => {
    await battle('victory');
    await until('window.__ember.mode==="result"');
    assert.equal(await js('window.emberCutscenes.active'), false);
    await click('#result-home');
  });
  await check('victory plays the configured ID once then restores the normal result', async () => {
    await js('window.emberCutscenes.setAfterBattle("victory","soldier-after-battle")');
    await battle('victory');
    await until('window.emberCutscenes.active');
    assert.equal(await js('window.emberCutscenes.state.id'), 'soldier-after-battle');
    assert.equal(await js('window.emberCutscenes.state.source'), 'battle');
    const snapshot = await js('JSON.stringify({souls:__ember.progression.data.souls,clock:__ember.world.clock})');
    await delay(200);
    assert.equal(await js('JSON.stringify({souls:__ember.progression.data.souls,clock:__ember.world.clock})'), snapshot);
    await shot('victory-conversation');
    for (let i = 0; i < 4; i++) {
      await key('Return');
    }
    assert.equal(await js('window.__ember.mode'), 'result');
    assert.equal(await js('document.getElementById("result-en").textContent'), 'VICTORY ACHIEVED');
    assert.equal(await js('__ember.world.flasks'), 5);
    assert.equal(await js('__ember.world.player.hp===__ember.world.player.maxHp'), true);
    await delay(180);
    assert.equal(await js('window.emberCutscenes.active'), false);
    await shot('victory-result');
    await click('#result-home');
  });
  await check('battle ID can change and cancellation still reaches the result', async () => {
    await js('window.emberCutscenes.setAfterBattle("victory","soldier-crossroads")');
    await battle('victory');
    await until('window.emberCutscenes.active');
    assert.equal(await js('window.emberCutscenes.state.id'), 'soldier-crossroads');
    await key('Escape');
    assert.equal(await js('window.__ember.mode'), 'result');
    await click('#result-home');
  });
  await check('disabled victory and default defeat go directly to result', async () => {
    await js('window.emberCutscenes.setAfterBattle("victory",null)');
    await battle('victory');
    await until('window.__ember.mode==="result"');
    assert.equal(await js('window.emberCutscenes.active'), false);
    await click('#result-home');
    await battle('defeat');
    await until('window.__ember.mode==="result"');
    assert.equal(await js('document.getElementById("result-en").textContent'), 'YOU DIED');
    assert.equal(await js('__ember.world.flasks'), 5);
    await click('#result-home');
  });
  await check('unknown IDs preserve the host and current battle mapping', async () => {
    assert.equal(await js('(()=>{try{emberCutscenes.play("missing");return false;}catch{return true;}})()'), true);
    assert.equal(await js('__ember.mode'), 'title');
    assert.equal(await js('(()=>{try{emberCutscenes.setAfterBattle("victory","missing");return false;}catch{return true;}})()'), true);
    assert.equal(await js('emberCutscenes.afterBattle.victory'), null);
  });
  await check('scene 3 plays departure and collapse, blocks repeated confirmation, and resets on replay', async () => {
    await click('[data-cutscene-id="black-knight-daughter"]');
    assert.equal(await js('document.getElementById("cutscene-text").textContent'), '娘はどこだ?');
    await shot('scene3-kneeling');
    for (let i = 0; i < 8; i++) await key('Return');
    assert.equal(await js('emberCutscenes.state.index'), 8);
    await key('Return');
    assert.equal(await js('document.getElementById("cutscene-next").disabled'), true);
    await key('Return');
    assert.equal(await js('emberCutscenes.state.index'), 9);
    await until('!document.getElementById("cutscene-next").disabled');
    assert.equal(await js('document.getElementById("cutscene-text").textContent'), '国が隠した竜の落し子か...英雄よ、頼んだぞ');
    assert.equal(await js('document.querySelector("[data-character=player]").style.visibility'), 'hidden');
    await shot('scene3-departed');
    await key('Return');
    assert.equal(await js('emberCutscenes.active'), true);
    await delay(1100);
    await shot('scene3-collapse');
    await until('!emberCutscenes.active');
    assert.equal(await js('__ember.mode'), 'title');
    await click('[data-cutscene-id="black-knight-daughter"]');
    assert.equal(await js('emberCutscenes.state.index'), 0);
    assert.equal(await js('document.querySelector("[data-character=player]").style.visibility'), 'visible');
    await key('Escape');
  });
  await check('scene 6 falls, blacks out, reveals witch2, and resets on replay', async () => {
    await click('[data-cutscene-id="witch-sacrifice"]');
    assert.equal(await js('window.emberCutscenes.state.total'), 5);
    await shot('scene6-kneeling');
    for (let i = 0; i < 4; i++) await click('#cutscene-next');
    assert.equal(await js('document.querySelector("#cutscene-text").textContent'), '!!');
    await click('#cutscene-next');
    await delay(1200);
    await shot('scene6-fallen');
    await until('!document.querySelector("#cutscene-blackout").hidden');
    await shot('scene6-blackout');
    await until('document.querySelector("#cutscene-blackout").hidden');
    await until('!document.querySelector("#cutscene-next").disabled');
    assert.equal(await js('window.emberCutscenes.active'), true);
    assert.equal(await js('document.querySelector(\'#cutscene-nameplates [data-character="witch"]\').textContent'), '魔女2');
    assert.equal(await js('document.querySelector(".cutscene-speech").style.visibility'), 'hidden');
    await shot('scene6-witch2-standing');
    await click('#cutscene-next');
    assert.equal(await js('window.emberCutscenes.active'), false);
    await click('[data-cutscene-id="witch-sacrifice"]');
    assert.equal(await js('window.emberCutscenes.state.index'), 0);
    assert.equal(await js('document.querySelector(\'#cutscene-nameplates [data-character="witch"]\').textContent'), '魔女');
    await click('#cutscene-exit');
  });
  await check('production static export contains the public scene API and bundled JSON', async () => {
    await win.loadFile(path.join(root, 'dist', 'index.html'));
    await settle();
    assert.equal(await js('typeof window.emberCutscenes.play'), 'function');
    assert.equal(await js('window.emberCutscenes.list.length'), 6);
    await click('[data-cutscene-id="soldier-crossroads"]');
    assert.equal(await js('document.getElementById("cutscene-text").textContent'), 'この先へ進みたい。門を通してくれないか？');
    await key('Return');
    assert.equal(await js('window.emberCutscenes.state.index'), 1);
    await shot('production-static');
  });
  assert.deepEqual(errors, [], 'No renderer or browser errors');
  await writeFile(path.join(output, 'results.json'), JSON.stringify({
    passed: results,
    errors
  }, null, 2));
}
app.whenReady().then(run).then(() => {
  console.log('Cutscene QA passed');
  app.exit(0);
}).catch(async error => {
  console.error(error);
  await mkdir(output, { recursive: true });
  await writeFile(path.join(output, 'results.json'), JSON.stringify({
    passed: results,
    errors,
    failure: error.stack
  }, null, 2));
  app.exit(1);
});
