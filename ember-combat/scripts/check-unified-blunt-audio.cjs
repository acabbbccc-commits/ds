const { app, BrowserWindow } = require('electron');
const { writeFile, mkdir, rename } = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.whenReady().then(async () => {
  const { build } = await import('vite');
  const out = path.join(root, 'qa/screenshots/unified-blunt/app');
  await build({ root, logLevel: 'error', define: { 'import.meta.env.DEV': 'true' }, build: { outDir: out } });
  await rename(path.join(out, 'game.html'), path.join(out, 'index.html'));
  const win = new BrowserWindow({ show: false });
  await win.loadFile(path.join(out, 'index.html'));
  const result = await win.webContents.executeJavaScript(`(async () => {
    const sound = window.__ember.sound;
    await sound.unlock();
    const reference = sound.samples.get('hammer:swing_light');
    const identical = buffer => buffer.length === reference.length && Array.from({ length: reference.numberOfChannels }, (_, c) => buffer.getChannelData(c).every((x, i) => x === reference.getChannelData(c)[i])).every(Boolean);
    const buffers = ['axe:swing_light','axe:swing_heavy','axe:hit','hammer:swing_light','hammer:swing_heavy','hammer:hit'].map(key => ({ key, identical: identical(sound.samples.get(key)), duration: sound.samples.get(key).duration }));
    const played = [];
    const create = sound.ctx.createBufferSource.bind(sound.ctx);
    sound.ctx.createBufferSource = () => {
      const source = create();
      source.start = () => played.push({ identical: identical(source.buffer) });
      return source;
    };
    for (const weapon of ['axe','mace','heavyKnightMace']) {
      for (const heavy of [false,true]) {
        const id = weapon + heavy;
        sound.play({ type:'swing', weapon, heavy, id });
        sound.play({ type:'hit', weapon, id });
      }
    }
    return { buffers, played };
  })()`, true);
  assert.ok(result.buffers.every(x => x.identical));
  assert.equal(result.played.length, 6);
  assert.ok(result.played.every(x => x.identical));
  await mkdir(path.join(root, 'qa/unified-blunt'), { recursive: true });
  await writeFile(path.join(root, 'qa/unified-blunt/result.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
  win.destroy();
  app.quit();
}).catch(error => { console.error(error); app.exit(1); });
