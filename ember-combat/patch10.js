import { installNpcRuntime } from './npc/runtime.js';
import { installNpcTeamBattle } from './npc_team_battle/runtime.js';

export { NPC_STATUS } from './npc/registry.js';
export { NPC_TEAM_BATTLE_MODE } from './npc_team_battle/battle.js';

export function installPatch10(app = globalThis.window?.__ember) {
  if (!app?.world || !app.scene || !app.hud || !app.start) {
    throw new Error('patch10.js を読み込む前にゲームを初期化してください。');
  }
  if (app.patch10?.teamBattle) return app.patch10;
  const runtime = installNpcRuntime(app, globalThis.document, {
    showEncounters: globalThis.window?.__emberNpcLauncher === true
  });
  const uninstall = runtime.uninstall;
  runtime.teamBattle = installNpcTeamBattle(app);
  runtime.uninstall = () => {
    if (app.patch10 !== runtime) return;
    runtime.teamBattle.uninstall();
    uninstall();
  };
  return runtime;
}

export async function launchPatch10Server(port = 5173) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new RangeError('--port は 1〜65535 の整数を指定してください。');
  }
  const { fileURLToPath } = process.getBuiltinModule('node:url');
  const { createRequire } = process.getBuiltinModule('node:module');
  const { createServer } = createRequire(import.meta.url)('vite');
  const server = await createServer({
    root: fileURLToPath(new URL('.', import.meta.url)),
    css: { postcss: { plugins: [] } },
    server: { host: '127.0.0.1', port, strictPort: true },
    plugins: [{
      name: 'npc-patch10-launcher',
      configureServer(vite) {
        vite.middlewares.use((request, _response, next) => {
          const url = new URL(request.url, 'http://127.0.0.1');
          if (url.pathname === '/' || url.pathname === '/index.html') {
            request.url = `/game.html${url.search}`;
          }
          next();
        });
      },
      transformIndexHtml: {
        order: 'pre',
        handler(html, { path }) {
          if (path !== '/' && path !== '/index.html' && path !== '/game.html') return html;
          const entry = html.replace(/<script>if\(location\.pathname\.endsWith\('\/game\.html'\).*?<\/script>/, '');
          return {
            html: entry,
            tags: [{ tag: 'script', children: 'window.__emberNpcLauncher = true;', injectTo: 'head-prepend' }]
          };
        }
      }
    }]
  });
  await server.listen();
  return server;
}

async function runFromCommandLine() {
  const { fileURLToPath } = process.getBuiltinModule('node:url');
  const { resolve } = process.getBuiltinModule('node:path');
  if (!process.argv[1] || resolve(process.argv[1]) !== fileURLToPath(import.meta.url)) return;
  const portArgument = process.argv.indexOf('--port');
  const port = portArgument < 0 ? 5173 : Number(process.argv[portArgument + 1]);
  const server = await launchPatch10Server(port);
  console.log(`対戦 http://127.0.0.1:${port}/game.html\nプレビュー http://127.0.0.1:${port}/npc/preview_npc.html`);
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, async () => {
      await server.close();
      process.exit(0);
    });
  }
}

if (typeof window === 'undefined' && typeof process !== 'undefined' && process.versions?.node) {
  runFromCommandLine().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
