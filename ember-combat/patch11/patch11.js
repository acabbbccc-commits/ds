import { createNpcCombatant } from '../npc/runtime.js';
import { facing } from '../src/core/math.js';
import { installMethodLayer } from '../src/core/method-layers.js';
import { PATCH11_BOSSES } from './roster.js';
import { createBossPresentation } from './presentation.js';
import { installBossSignatures, prepareBossSignatures } from './signatures.js';
import { installSignatureEffects } from './signature-effects.js';

const BOSS_MODE_PREFIX = 'patch11:';
const BLACK_KNIGHT_HP_MULTIPLIER = 1.5;
const DEFAULT_PREVIEW_PORT = 5173;
export const PATCH11_PREVIEW_PARAM = 'patch11Preview';

export function installPatch11(app, doc = globalThis.document) {
  if (app.patch11) return app.patch11;
  const { world, hud, scene } = app;
  const preview = new URLSearchParams(doc?.location?.search).get(PATCH11_PREVIEW_PARAM) === '1';
  const bossProfilesByMode = new Map(PATCH11_BOSSES.map(profile => [BOSS_MODE_PREFIX + profile.id, profile]));
  const start = bossId => {
    const mode = BOSS_MODE_PREFIX + bossId;
    if (!bossProfilesByMode.has(mode)) throw new RangeError(`不明なボス ID ${bossId}`);
    app.startMode(mode);
  };
  const presentation = doc ? createBossPresentation(doc, PATCH11_BOSSES, start, preview) : null;
  const removeBossSignatures = installBossSignatures(world);
  const removeSignatureEffects = installSignatureEffects(world, scene);
  const removeBlackKnightHealthBoost = installMethodLayer(world, 'createEnemyActor', createEnemyActor => function (...args) {
    const enemy = createEnemyActor.apply(this, args);
    if (enemy.type === 'blackKnight') {
      enemy.maxHp = Math.round(enemy.maxHp * BLACK_KNIGHT_HP_MULTIPLIER);
      enemy.hp = Math.round(enemy.hp * BLACK_KNIGHT_HP_MULTIPLIER);
    }
    return enemy;
  });
  const removeBossReset = installMethodLayer(world, 'reset', resetWorld => function (options = this.options) {
    this.patch11Boss = null;
    const resetResult = resetWorld.call(this, options);
    const bossProfile = bossProfilesByMode.get(options.mode);
    if (bossProfile) {
      const spawnPosition = { x: 0, z: -0.85 };
      this.patch11Boss = createNpcCombatant(this, bossProfile, { ...spawnPosition, angle: facing(spawnPosition, this.player) });
      prepareBossSignatures(this.patch11Boss, this.clock);
      this.enemies = [this.patch11Boss];
    }
    return resetResult;
  });
  const removeBossHudReset = installMethodLayer(hud, 'reset', resetHud => function (currentWorld, ...args) {
    const result = resetHud.call(this, currentWorld, ...args);
    presentation?.reset(currentWorld.patch11Boss);
    return result;
  });
  const removeBossHudUpdate = installMethodLayer(hud, 'update', updateHud => function (dt, currentWorld, ...args) {
    const result = updateHud.call(this, dt, currentWorld, ...args);
    presentation?.update(currentWorld.patch11Boss);
    return result;
  });
  const api = {
    preview,
    buttons: presentation?.buttons ?? [],
    start,
    startFirst: () => start(PATCH11_BOSSES[0].id),
    uninstall() {
      if (app.patch11 !== api) return;
      const shouldReturnToTitle = Boolean(world.patch11Boss);
      removeBossHudUpdate();
      removeBossHudReset();
      removeBossReset();
      removeBlackKnightHealthBoost();
      removeSignatureEffects();
      removeBossSignatures();
      world.patch11Boss = null;
      presentation?.dispose();
      delete app.patch11;
      if (shouldReturnToTitle) app.home();
    }
  };
  app.patch11 = api;
  return api;
}

export async function launchPatch11Server(port = DEFAULT_PREVIEW_PORT) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new RangeError('--port は 0〜65535 の整数を指定してください。');
  }
  const { createRequire } = process.getBuiltinModule('node:module');
  const { fileURLToPath } = process.getBuiltinModule('node:url');
  const { createServer } = createRequire(import.meta.url)('vite');
  const server = await createServer({
    root: fileURLToPath(new URL('../', import.meta.url)),
    server: { host: '127.0.0.1', port, strictPort: true }
  });
  await server.listen();
  return server;
}

async function launchFromCommandLine() {
  const { resolve } = process.getBuiltinModule('node:path');
  const { fileURLToPath } = process.getBuiltinModule('node:url');
  if (!process.argv[1] || resolve(process.argv[1]) !== fileURLToPath(import.meta.url)) return;
  const portOptionIndex = process.argv.indexOf('--port');
  const requestedPort = portOptionIndex < 0 ? DEFAULT_PREVIEW_PORT : Number(process.argv[portOptionIndex + 1]);
  const server = await launchPatch11Server(requestedPort);
  const { port } = server.httpServer.address();
  const url = `http://127.0.0.1:${port}`;
  console.log(`スタート画面 ${url}/game.html\nボス戦プレビュー ${url}/patch11/boss_only_preview.html`);
}

if (typeof window === 'undefined' && typeof process !== 'undefined' && process.versions?.node) {
  launchFromCommandLine().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
