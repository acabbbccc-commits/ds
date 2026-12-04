import {
  copyFile,
  cp,
  mkdir,
  rename,
  rm
} from 'node:fs/promises';
import {
  resolve,
  sep
} from 'node:path';
const root = resolve(import.meta.dirname, '..');
await rename(resolve(root, 'dist/game.html'), resolve(root, 'dist/index.html'));
await mkdir(resolve(root, 'dist/patch11'), { recursive: true });
await copyFile(resolve(root, 'patch11/boss_only_preview.html'), resolve(root, 'dist/patch11/boss_only_preview.html'));
if (process.argv.includes('--dist-only')) {
  console.log('Static entry generated: dist/index.html');
} else {
  await copyFile(resolve(root, 'dist/index.html'), resolve(root, 'index.html'));
  const assetDir = resolve(root, 'assets');
  if (assetDir !== root + sep + 'assets') {
    throw new Error('Invalid generated assets directory');
  }
  await rm(assetDir, {
    recursive: true,
    force: true
  });
  await cp(resolve(root, 'dist/assets'), assetDir, { recursive: true });
  await copyFile(resolve(root, 'dist/ember.svg'), resolve(root, 'ember.svg'));
  console.log('Static entry exported: /ember-combat/index.html');
}
