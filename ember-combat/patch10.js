import { installNpcRuntime } from './npc/runtime.js';
import { NPCS } from './npc/registry.js';
import { installNpcTeamBattle } from './npc_team_battle/runtime.js';
import { spawnSummon, summonPosition } from './patch10_1.js';
import { installMethodLayer } from './src/core/method-layers.js';

export { NPC_STATUS } from './npc/registry.js';
export { NPC_TEAM_BATTLE_MODE } from './npc_team_battle/battle.js';

function summonComboAllies(world, player, random) {
  if (player !== world.player || !player.summonerPlayer || player.hp <= 0 || world.finished || world.npcTeamBattle) return;
  const session = world.comboState?.session;
  const bonuses = session?.patch8?.summoning ?? {};
  const preferred = bonuses.roster?.length ? NPCS.filter(npc => bonuses.roster.includes(npc.id)) : [];
  const roster = preferred.length ? preferred : NPCS;
  const target = session?.target ?? world.lock ?? world.attackTarget(player);

  for (let count = 0; count < 1 + (bonuses.extraSummons ?? 0); count++) {
    const position = summonPosition(world, player, target);
    if (!position) break;
    const profile = roster[Math.floor(random() * roster.length)];
    spawnSummon(world, player, profile, position, { bonuses, combo: true });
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
  const uninstall = runtime.uninstall;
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
