import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const { output } = await build({
  root,
  configFile: false,
  base: './',
  publicDir: false,
  build: {
    write: false,
    modulePreload: false,
    rollupOptions: {
      input: fileURLToPath(new URL('../patch8-check.html', import.meta.url)),
      output: { format: 'iife', inlineDynamicImports: true }
    }
  }
});

const entry = output.find(file => file.type === 'chunk' && file.isEntry);
const page = output.find(file => file.fileName === 'patch8-check.html');
const scriptTag = entry && `<script type="module" crossorigin src="./${entry.fileName}"></script>`;
if (output.length !== 2 || !entry || typeof page?.source !== 'string' || !page.source.includes(scriptTag)) {
  throw new Error('検証ページを単体 HTML にまとめられませんでした。');
}
const inlineScript = `<script>${entry.code.replace(/<\/script/gi, '<\\/script')}</script>`;
const html = page.source.replace(scriptTag, '').replace('</body>', () => `${inlineScript}\n</body>`);
const outputDirectory = new URL('../dist/', import.meta.url);
await mkdir(outputDirectory, { recursive: true });
await writeFile(new URL('patch8-check.html', outputDirectory), html);
console.log('dist/patch8-check.html');
