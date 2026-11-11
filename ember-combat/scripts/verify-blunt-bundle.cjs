const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const audioRoot = path.join(root, 'sound_new');
const source = fs.readFileSync(path.join(audioRoot, 'hammer/swing_light.wav'));
const hash = crypto.createHash('sha256').update(source).digest('hex');
const names = ['axe','hammer'].flatMap(g => ['hit','swing_light','swing_heavy'].map(a => `${g}/${a}.wav`));
for (const name of names) assert.deepEqual(fs.readFileSync(path.join(audioRoot, name)), source);
const html = fs.readFileSync(path.join(root, 'dist/index.html'), 'utf8');
const asset = html.match(/src="\.\/(assets\/[^" ]+\.js)"/)[1];
const bundle = fs.readFileSync(path.join(root, 'dist', asset), 'utf8');
assert.ok(bundle.includes(source.toString('base64')));
const manifestPath = path.join(audioRoot, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
for (const entry of manifest.entries) {
  if (!names.includes(entry.file)) continue;
  entry.delivered_sha256 = hash;
  entry.duration = 0.165;
  entry.audio_assignment = 'heavyKnightMace R1 / hammer:swing_light';
  entry.postprocess = { source: 'hammer/swing_light.wav', identical_file_sha256: hash };
}
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
const pagePath = path.join(audioRoot, 'compare.html');
const page = fs.readFileSync(pagePath, 'utf8').replace(/const DATA=.*?;const E=/s, () => `const DATA=${JSON.stringify(manifest).replaceAll('</', '<\\/')};const E=`);
fs.writeFileSync(pagePath, page);
console.log(JSON.stringify({ sixFilesIdentical: true, exactWaveEmbeddedInProductionBundle: true, asset, sha256: hash }));
