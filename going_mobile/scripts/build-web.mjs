import { rename } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build, normalizePath } from 'vite';

const mobileRoot = resolve(import.meta.dirname, '..');
const gameRoot = resolve(mobileRoot, '..', 'ember-combat');
const outputDir = resolve(mobileRoot, 'www');
const gameEntry = normalizePath(resolve(gameRoot, 'src/main.js'));
const touchControls = normalizePath(resolve(mobileRoot, 'web/touch-controls.js'));
const touchStyles = normalizePath(resolve(mobileRoot, 'web/touch-controls.css'));

await build({
  configFile: false,
  root: gameRoot,
  base: './',
  plugins: [{
    name: 'ember-mobile',
    enforce: 'pre',
    resolveId(source) {
      if (source === 'three' || source.startsWith('three/')) {
        return this.resolve(source, import.meta.filename, { skipSelf: true });
      }
    },
    transform(source, id) {
      if (id !== gameEntry) return;
      return `${source}
import { mountMobileControls } from ${JSON.stringify(touchControls)};
import ${JSON.stringify(touchStyles)};
mountMobileControls(gameContext);
if (new URLSearchParams(window.location.search).get('mobileTest') === '1') {
  window.__ember = gameContext;
}
`;
    }
  }],
  build: {
    outDir: outputDir,
    emptyOutDir: true,
    modulePreload: false,
    rollupOptions: { input: resolve(gameRoot, 'game.html') }
  }
});

await rename(resolve(outputDir, 'game.html'), resolve(outputDir, 'index.html'));
