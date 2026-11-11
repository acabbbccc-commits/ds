import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { Script } from 'node:vm';
import { build } from 'vite';
import { COMBAT_SAMPLE_URLS } from '../src/audio/samples.js';
test('production HTML loads a deferred classic bundle and local CSS over file://', async () => {
  const {output} = await build({
    root: resolve(import.meta.dirname, '..'),
    logLevel: 'silent',
    build: { write: false }
  });
  const html = output.find(asset => asset.fileName === 'game.html').source;
  const scripts = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/g)];
  assert.equal(scripts.length, 1);
  assert.match(scripts[0][0], /\bdefer\b/);
  assert.doesNotMatch(html, /\btype="module"|\bcrossorigin\b|\bmodulepreload\b/);
  const chunks = output.filter(asset => asset.type === 'chunk');
  assert.equal(chunks.length, 1, 'three.js and the game must share a classic bundle');
  assert.equal(scripts[0][1], `./${ chunks[0].fileName }`);
  assert.deepEqual(chunks[0].imports, []);
  assert.deepEqual(chunks[0].dynamicImports, []);
  assert.doesNotThrow(() => new Script(chunks[0].code), 'bundle must parse as a classic script');
  assert.equal((chunks[0].code.match(/data:audio\/wav;base64,/g) || []).length, Object.keys(COMBAT_SAMPLE_URLS).length, 'all combat samples must be embedded for file:// and desktop playback');
  const styles = [...html.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"[^>]*>/g)];
  assert.equal(styles.length, 1);
  assert.ok(output.some(asset => `./${ asset.fileName }` === styles[0][1]), 'local stylesheet must exist');
});
