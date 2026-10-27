import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  plugins: [{
    name: 'file-url-entry',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        // file:// blocks module scripts and CORS-enabled local stylesheets.
        // Defer the classic bundle until the game's DOM has been parsed.
        return html
          .replace(/<script type="module" crossorigin /g, '<script defer ')
          .replace(/<link rel="stylesheet" crossorigin /g, '<link rel="stylesheet" ');
      },
    },
  }],
  build: {
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: {
      input: 'game.html',
      output: { format: 'iife', inlineDynamicImports: true },
    },
  },
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
});
