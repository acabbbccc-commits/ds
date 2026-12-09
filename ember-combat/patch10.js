import { installNpcRuntime } from './npc/runtime.js';
import { NPCS } from './npc/registry.js';
import { installNpcTeamBattle } from './npc_team_battle/runtime.js';
import { spawnSummon, summonPosition } from './patch10_1.js';
import { installMethodLayer } from './src/core/method-layers.js';

export { NPC_STATUS } from './npc/registry.js';
export { NPC_TEAM_BATTLE_MODE } from './npc_team_battle/battle.js';

const DEFAULT_PATCH10_PORT = 5173;

function summonComboAllies(world, player, random) {
  if (player !== world.player || !player.summonerPlayer || player.hp <= 0 || world.finished || world.npcTeamBattle) return;
  const comboSession = world.comboState?.session;
  const summonBonuses = comboSession?.patch8?.summoning ?? {};
  const preferredRoster = summonBonuses.roster?.length
    ? NPCS.filter(npc => summonBonuses.roster.includes(npc.id))
    : [];
  const summonRoster = preferredRoster.length ? preferredRoster : NPCS;
  const target = comboSession?.target ?? world.lock ?? world.attackTarget(player);

  for (let summonIndex = 0; summonIndex < 1 + (summonBonuses.extraSummons ?? 0); summonIndex++) {
    const position = summonPosition(world, player, target);
    if (!position) break;
    const profile = summonRoster[Math.floor(random() * summonRoster.length)];
    spawnSummon(world, player, profile, position, { bonuses: summonBonuses, combo: true });
  }
}

export function installPatch10(app = globalThis.window?.__ember, { random = Math.random } = {}) {
  if (!app?.world || !app.scene || !app.hud || !app.start) {
    throw new Error('patch10.js を読み込む前にゲームを初期化してください。');
  }
  if (app.patch10?.teamBattle) return app.patch10;
  const runtime = installNpcRuntime(app, globalThis.document, {
    showPreviewLink: globalThis.window?.__emberNpcLauncher === true
  });
  const uninstallNpcRuntime = runtime.uninstall;
  runtime.teamBattle = installNpcTeamBattle(app);
  const removeComboSummons = installMethodLayer(app.world, 'emit', next => function (type, actor, extra) {
    const result = next.call(this, type, actor, extra);
    if (type === 'comboSuccess') summonComboAllies(this, actor, random);
    return result;
  });
  runtime.uninstall = () => {
    if (app.patch10 !== runtime) return;
    removeComboSummons();
    runtime.teamBattle.uninstall();
    uninstallNpcRuntime();
  };
  return runtime;
}

export async function launchPatch10Server(port = DEFAULT_PATCH10_PORT) {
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
          const requestUrl = new URL(request.url, 'http://127.0.0.1');
          if (requestUrl.pathname === '/' || requestUrl.pathname === '/index.html') {
            request.url = `/game.html${requestUrl.search}`;
          }
          next();
        });
      },
      transformIndexHtml: {
        order: 'pre',
        handler(html, { path }) {
          if (path !== '/' && path !== '/index.html' && path !== '/game.html') return html;
          const htmlWithoutGameRedirect = html.replace(/<script>if\(location\.pathname\.endsWith\('\/game\.html'\).*?<\/script>/, '');
          return {
            html: htmlWithoutGameRedirect,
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
  const portFlagIndex = process.argv.indexOf('--port');
  const port = portFlagIndex < 0 ? DEFAULT_PATCH10_PORT : Number(process.argv[portFlagIndex + 1]);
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
