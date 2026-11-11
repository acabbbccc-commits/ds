const { app, BrowserWindow } = require('electron');
const { mkdir, writeFile, rename } = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

app.whenReady().then(async () => {
  const { build } = await import('vite');
  const out = path.join(root, 'qa/screenshots/combat-audio/app');
  await build({ root, logLevel: 'error', define: { 'import.meta.env.DEV': 'true' }, build: { outDir: out } });
  await rename(path.join(out, 'game.html'), path.join(out, 'index.html'));
  const win = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false } });
  await win.loadFile(path.join(out, 'index.html'));
  const result = await win.webContents.executeJavaScript(`(async () => {
    const a = window.__ember;
    await a.sound.unlock();
    window.requestAnimationFrame = () => 0;
    const starts = [];
    const create = a.sound.ctx.createBufferSource.bind(a.sound.ctx);
    a.sound.ctx.createBufferSource = () => {
      const source = create();
      const start = source.start.bind(source);
      source.start = (when, offset) => {
        starts.push({ duration: source.buffer.duration, when, offset, now: a.sound.ctx.currentTime });
        start(when, offset);
      };
      return source;
    };
    a.world.reset({ encounter: 'soldier-solo', weapon: 'sword' });
    a.world.aiFrozen = true;
    a.scene.bind(a.world);
    a.world.startCritical(a.world.player, a.world.enemies[0], 'riposte');
    a.world.drainEvents();
    let visualHits = 0;
    for (let i = 0; i < 130; i++) {
      a.world.step(1 / 120);
      for (const event of a.world.drainEvents()) {
        if (event.type !== 'hit' || !event.critical) continue;
        a.scene.event(event);
        visualHits++;
        a.sound.play(event);
      }
    }
    a.sound.play({ type: 'parry' });
    return { durations: [...a.sound.samples].map(([name, buffer]) => ({ name, duration: buffer.duration })), starts, visualHits };
  })()`, true);
  assert.equal(result.visualHits, 1);
  const { COMBAT_SAMPLE_URLS } = await import('../src/audio/samples.js');
  assert.deepEqual(result.durations.map(x => x.name).sort(), Object.keys(COMBAT_SAMPLE_URLS).sort());
  assert.equal(result.starts.length, 2);
  assert.equal(result.starts[0].duration, 3);
  assert.equal(result.starts[0].offset, 0.18);
  assert.equal(result.starts[1].duration, 0.95);
  assert.equal(result.starts[1].offset, 0);
  for (const start of result.starts) assert.ok(Math.abs(start.when - start.now) < 0.02);
  await mkdir(path.join(root, 'qa/combat-audio'), { recursive: true });
  await writeFile(path.join(root, 'qa/combat-audio/result.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  win.destroy();
  app.quit();
}).catch(error => {
  console.error(error);
  app.exit(1);
});
