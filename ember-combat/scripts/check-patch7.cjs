const { app, BrowserWindow } = require('electron');
const { mkdir, rename, writeFile } = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'qa', 'screenshots', 'patch7');
const errors = [];
let win;
const js = async code => {
  try { return await win.webContents.executeJavaScript(code, true); }
  catch (error) { console.error(code); throw error; }
};

async function capture(name) {
  await js('new Promise(resolve => window.patch7RAF(() => window.patch7RAF(resolve)))');
  await writeFile(path.join(out, `${name}.png`), (await win.webContents.capturePage()).toPNG());
}

async function run() {
  await mkdir(out, { recursive: true });
  const { build } = await import('vite');
  const buildDir = path.join(out, 'app');
  await build({ root, logLevel: 'error', define: { 'import.meta.env.DEV': 'true' },
    build: { outDir: buildDir, emptyOutDir: true } });
  await rename(path.join(buildDir, 'game.html'), path.join(buildDir, 'index.html'));
  win = new BrowserWindow({ show: false, width: 1440, height: 1000,
    webPreferences: { offscreen: true, backgroundThrottling: false, partition: 'patch7-qa', sandbox: true, contextIsolation: true } });
  win.webContents.on('console-message', event => {
    if (event.level === 'error' && !/fonts.googleapis|ERR_BLOCKED_BY_CLIENT/.test(event.message)) errors.push(event.message);
  });
  win.webContents.on('render-process-gone', (_event, details) => errors.push(details.reason));
  win.webContents.session.webRequest.onBeforeRequest({ urls: ['https://fonts.googleapis.com/*', 'https://fonts.gstatic.com/*'] },
    (_details, callback) => callback({ cancel: true }));
  await win.loadFile(path.join(buildDir, 'index.html'));
  assert.equal(await js('!!window.__ember?.patch7'), true);
  await js(`(() => {
    window.patch7RAF = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = () => 0;
    Object.defineProperty(navigator, 'getGamepads', {value: () => [], writable: true});
    const c = window.__ember;
    c.start();
    c.scene.cameraRig.update = () => {};
    window.patch7Frame = (steps = 2) => {
      for (let i = 0; i < steps; i++) c.world.step(1/120, {move:{x:0,y:0},pressed:{},held:{},released:{}}, 0);
      for (const e of c.world.drainEvents()) {
        c.scene.event(e); c.hud.event(e, c.world, c.scene);
      }
      c.scene.update(1/60, c.world.clock, {move:{x:0,y:0},camera:{x:0,y:0}}, false);
      c.hud.update(1/60, c.world, c.scene, true);
    };
    window.patch7Setup = () => {
      const w = c.world;
      w.reset({encounter:'group',weapon:'sword'});
      w.aiFrozen = true;
      Object.assign(w.player, {x:0,y:0,z:0,angle:0});
      w.enemies.forEach((e, i) => Object.assign(e, {x:(i-1)*3,y:0,z:4,angle:Math.PI,hp:9999,maxHp:9999,guard:false}));
      c.scene.bind(w); c.hud.reset(w);
      c.scene.camera.position.set(6, 5, -7);
      c.scene.camera.lookAt(0, 1, 2);
      c.scene.camera.updateMatrixWorld(true);
      window.patch7Frame(0);
    };
    window.patch7Setup();
    const w = c.world;
    Object.assign(w.enemies[1], {x:1.7,z:0.2,hp:0});
    c.patch7.config.fireChance = 1;
    w.kill(w.enemies[1]);
    Object.assign(w.enemies[2], {x:-2,z:1.7,hp:0});
    c.patch7.config.fireChance = 0;
    w.kill(w.enemies[2]);
    window.patch7Frame();
  })()`);
  assert.deepEqual(await js('window.__ember.patch7.drops.map(drop => drop.element)'), ['fire', 'poison']);
  await capture('loot-preview');
  assert.equal(await js(`!!document.querySelector('img[alt*="3Dプレビュー"]')`), true);

  const results = {};
  for (const element of ['fire', 'poison']) {
    const alive = await js(`(() => {
      window.patch7Setup();
      const c = window.__ember, w = c.world, target = w.enemies[0];
      Object.assign(target, {x:0,z:3});
      const drop = c.patch7.spawnDrop('${element}', {x:1.6,y:0,z:0});
      for(let i=0;i<12;i++) window.patch7Frame();
      w.player.x = 1.6;
      window.patch7Frame();
      if(!c.patch7.enchantment) throw Error('Contact pickup failed');
      Object.assign(w.player, {x:0,z:0});
      w.hit(w.player, target, {ar:1,poise:0,bleed:0,kind:'light'});
      for(let i=0;i<45;i++) window.patch7Frame();
      return {
        status: c.patch7.getStatus(target), stats: c.patch7.getEffectsStats()['${element}'],
        numbers: [...document.querySelectorAll('.patch7-${element}')].map(node => ({text:node.textContent,color:getComputedStyle(node).color})),
        gauge: {hidden:document.getElementById('patch7-enchantment').hidden, element:document.getElementById('patch7-enchantment').dataset.element},
        dropCount: c.patch7.drops.length
      };
    })()`);
    assert.equal(alive.status.element, element);
    assert.equal(alive.gauge.hidden, false);
    assert.equal(alive.gauge.element, element);
    assert.equal(alive.dropCount, 0);
    assert.ok(alive.stats.activeEmitters > 0);
    assert.ok(alive.numbers.length >= 3);
    assert.ok(alive.numbers.every(number => number.text === '1'));
    await capture(`${element}-dot`);
    const dying = await js(`(() => {
      const c = window.__ember, w = c.world, target = w.enemies[0];
      target.hp = 1;
      for(let i=0;i<45;i++) window.patch7Frame();
      return {state:target.state, stats:c.patch7.getEffectsStats()['${element}'], kills:w.kills};
    })()`);
    assert.equal(dying.state, 'dead');
    assert.equal(dying.kills, 1);
    assert.equal(dying.stats.corpses, 1);
    await capture(`${element}-death`);
    assert.equal(await js(`(() => {
      const c = window.__ember, target=c.world.enemies[0];
      for(let i=0;i<300;i++) window.patch7Frame();
      return c.scene.rigs.find(r=>r.actor===target).root.parent === null;
    })()`), true);
    results[element] = { alive, dying };
  }
  assert.deepEqual(errors, []);
  await writeFile(path.join(out, 'result.json'), JSON.stringify({ results, errors }, null, 2));
  console.log(JSON.stringify({ passed: true, screenshots: out, results, errors }, null, 2));
}

app.whenReady().then(run).then(() => app.exit(0)).catch(error => {
  console.error(error, errors);
  app.exit(1);
});
