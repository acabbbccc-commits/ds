import { defineConfig } from 'vite';
import { patch11PreviewEntry } from './patch11/vite.js';
export default defineConfig({
  base: './',
  plugins: [patch11PreviewEntry(), {
      name: 'file-url-entry',
      apply: 'build',
      transformIndexHtml: {
        order: 'post',
        handler(html) {
          return html.replace(/<script type="module" crossorigin /g, '<script defer ').replace(/<link rel="stylesheet" crossorigin /g, '<link rel="stylesheet" ');
        }
      }
    }],
  build: {
    assetsInlineLimit: filePath => filePath.endsWith('.wav') ? true : undefined,
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: {
      input: 'game.html',
      output: {
        format: 'iife',
        inlineDynamicImports: true
      }
    }
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true
  }
});
