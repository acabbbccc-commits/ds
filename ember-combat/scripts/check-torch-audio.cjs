const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false });
  const errors = [];
  win.webContents.on('console-message', (_e, _l, message) => console.log(message));
  await win.loadFile(path.resolve('torch-audio-check.html'));
  const result = await win.webContents.executeJavaScript(`(async () => {
    if (!window.torchAudioCheck) throw new Error(document.getElementById('status').textContent);
    const { sound, traces } = window.torchAudioCheck;
    await sound.unlock();
    const render = async key => {
      const offline = new OfflineAudioContext(1, 96000, 48000);
      for (const item of traces[key].selected) {
        const source = offline.createBufferSource(); source.buffer = sound.samples.get(item.name); source.connect(offline.destination); source.start(item.time);
      }
      return (await offline.startRendering()).getChannelData(0);
    };
    const decodedMatches = {};
    for (const kind of ['light', 'heavy']) {
      const a = await render('player' + kind), b = await render('torch' + kind);
      decodedMatches[kind] = a.every((x, i) => x === b[i]);
      if (!decodedMatches[kind]) throw new Error('Decoded waveform mismatch');
    }
    const rows = Object.entries(traces).map(([key, value]) => ({ key, selected: value.selected }));
    return { decodedMatches, rows, buttons: document.querySelectorAll('button').length, loaded: sound.samples.size, status: document.getElementById('status').textContent };
  })()`);
  assert.equal(result.buttons, 12);
  for (const kind of ['light', 'heavy']) {
    const a = result.rows.find(x => x.key === 'player' + kind).selected;
    const b = result.rows.find(x => x.key === 'torch' + kind).selected;
    assert.deepEqual(a.map(x => x.name), b.map(x => x.name));
    assert.equal(a.length, 2);
  }
  fs.writeFileSync('qa/torch-audio-check.json', JSON.stringify({ ...result, errors }, null, 2));
  console.log(JSON.stringify(result));
  win.destroy(); app.quit();
}).catch(error => { console.error(error); app.exit(1); });

