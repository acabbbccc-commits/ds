const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { existsSync } = require('node:fs');
const { mkdir, mkdtemp, rename, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'qa', 'screenshots', 'patch10', 'app');
const checkExport = process.argv.includes('--static');
const errors = [];
let send;
let page;

function chromePath() {
  const installed = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean);
  const candidates = [...installed.map(dir => path.join(dir, 'Google', 'Chrome', 'Application', 'chrome.exe')),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'];
  return process.env.PATCH10_CHROME || candidates.find(existsSync) || 'google-chrome';
}

function launchChrome(profile) {
  const args = ['--headless', '--no-first-run', '--disable-background-networking', '--disable-extensions',
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--remote-debugging-pipe', '--user-data-dir=' + profile];
  if (process.env.PATCH10_CHROME_NO_SANDBOX === '1') args.push('--no-sandbox');
  const chrome = spawn(chromePath(), [...args, 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], windowsHide: true });
  const pending = new Map();
  const listeners = new Map();
  let id = 0;
  let buffer = '';
  function fail(error) {
    for (const { reject } of pending.values()) reject(error);
    pending.clear();
    for (const { reject } of listeners.values()) reject(error);
    listeners.clear();
  }
  chrome.on('error', fail);
  chrome.on('exit', (code, signal) => fail(new Error(`Chrome exited (${code ?? signal})`)));
  chrome.stdio[3].on('error', fail);
  chrome.stdio[4].setEncoding('utf8').on('data', chunk => {
    buffer += chunk;
    const received = buffer.split('\0');
    buffer = received.pop();
    for (const raw of received) {
      const message = JSON.parse(raw);
      const call = pending.get(message.id);
      if (call) {
        pending.delete(message.id);
        if (message.error) call.reject(new Error(message.error.message));
        else call.resolve(message.result);
      }
      const listener = listeners.get(message.method);
      if (listener) {
        listeners.delete(message.method);
        listener.resolve(message.params);
      }
      if (message.method === 'Runtime.exceptionThrown') {
        errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
      }
      if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
        errors.push(message.params.args.map(arg => arg.value ?? arg.description).join(' '));
      }
    }
  });
  return {
    send(method, params, sessionId) {
      return new Promise((resolve, reject) => {
        const message = { id: ++id, method, params, sessionId };
        pending.set(id, { resolve, reject });
        chrome.stdio[3].write(JSON.stringify(message) + '\0');
      });
    },
    event(method) {
      return new Promise((resolve, reject) => listeners.set(method, { resolve, reject }));
    },
    async close() {
      if (chrome.exitCode !== null || chrome.signalCode !== null || !chrome.pid) return;
      const closed = new Promise(resolve => chrome.once('exit', resolve));
      await this.send('Browser.close').catch(() => chrome.kill());
      await closed;
    }
  };
}

async function evaluate(expression) {
  const { exceptionDetails, result } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }, page);
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
  return result.value;
}

async function until(expression, description, timeout = 45000) {
  const result = await evaluate(`(async () => {
    const expires = performance.now() + ${timeout};
    while (performance.now() < expires) {
      const result = (${expression});
      if (result) return result;
      await new Promise(resolve => setTimeout(resolve, 40));
    }
    return false;
  })()`);
  assert.ok(result, description);
  return result;
}

function key(type, key, code, keyCode) {
  return send('Input.dispatchKeyEvent', {
    type,
    key,
    code,
    windowsVirtualKeyCode: keyCode
  }, page);
}

async function returnToTitle() {
  const mode = await evaluate('window.__ember.mode');
  if (mode === 'result') {
    await evaluate('document.querySelector("#result-home").click()');
  } else {
    await evaluate(`document.querySelector('#pause-button').click();
      document.querySelector('#pause-home').click()`);
  }
  assert.equal(await evaluate('window.__ember.mode'), 'title');
}

async function checkBattle() {
  const start = await evaluate(`(() => {
    const c = window.__ember;
    document.querySelector('#npc-team-battle-button').click();
    return {
      spawned: c.world.npcTeamBattle.spawned,
      red: c.world.enemies.filter(actor => actor.faction === 'red').length,
      blue: c.world.enemies.filter(actor => actor.faction === 'blue').length,
      rigs: c.scene.rigs.filter(rig => rig.actor.faction === 'red' || rig.actor.faction === 'blue').length,
      hp: c.world.player.hp
    };
  })()`);
  const { hp, ...initialRoster } = start;
  assert.deepEqual(initialRoster, { spawned: 20, red: 10, blue: 10, rigs: 20 });
  const battle = await until(`(() => {
    const { world, scene } = window.__ember;
    const { npcTeamBattle, enemies } = world;
    if (!npcTeamBattle.reinforcementsArrived) return;
    const factions = new Map(enemies.map(actor => [actor.id, actor.faction]));
    const hits = window.patch10Events.filter(event => event.type === 'hit' && factions.has(event.from));
    if (!hits.length) return;
    return {
      spawned: npcTeamBattle.spawned,
      red: enemies.filter(actor => actor.faction === 'red' && actor.reinforcement).length,
      blue: enemies.filter(actor => actor.faction === 'blue' && actor.reinforcement).length,
      hp: world.player.hp,
      hits: hits.length,
      friendlyHits: hits.filter(event => factions.get(event.from) === factions.get(event.id)).length,
      spectatorHits: hits.filter(event => event.id === world.player.id).length,
      reinforcementRigs: scene.rigs.filter(rig => rig.actor.reinforcement).length
    };
  })()`, 'NPCs should deal opposing-team damage and both squads should reinforce');
  assert.equal(battle.spawned, 40);
  assert.equal(battle.red, 10);
  assert.equal(battle.blue, 10);
  assert.equal(battle.reinforcementRigs, 20);
  assert.equal(battle.friendlyHits, 0);
  assert.equal(battle.spectatorHits, 0);
  assert.equal(battle.hp, hp);
  const screen = await send('Page.captureScreenshot', { format: 'png' }, page);
  await writeFile(path.join(path.dirname(output), 'battle.png'), Buffer.from(screen.data, 'base64'));
  const winner = await until('window.__ember.world.npcTeamBattle.winner', 'NPC battle should reach a result', 100000);
  assert.ok(['red', 'blue', 'draw'].includes(winner));
  await until('window.__ember.mode === "result" && !document.querySelector("#result").hidden', 'NPC battle result should be visible');
  const retry = await evaluate(`(() => {
    document.querySelector('#retry-button').click();
    return { spawned: window.__ember.world.npcTeamBattle.spawned, mode: window.__ember.mode };
  })()`);
  assert.deepEqual(retry, { spawned: 20, mode: 'play' });
  await returnToTitle();
  return { start, battle, winner, retry };
}

async function checkSummoner() {
  const start = await evaluate(`(() => {
    const c = window.__ember;
    const choices = [...document.querySelectorAll('[name="witch-player"]')].map(input => input.value);
    document.querySelector('[name="witch-player"][value="summoner"]').click();
    document.querySelector('#start-button').click();
    window.patch10Events.length = 0;
    return { choices, summoner: Boolean(c.world.player.summonerPlayer), battle: Boolean(c.world.npcTeamBattle) };
  })()`);
  assert.deepEqual(start, { choices: ['normal', 'witch', 'summoner'], summoner: true, battle: false });
  await key('keyDown', 'c', 'KeyC', 67);
  await key('keyUp', 'c', 'KeyC', 67);
  const hit = await until(`(() => {
    const { world, scene } = window.__ember;
    const allies = world.enemies.filter(actor => actor.summonOwner === world.player);
    const targets = world.enemies.filter(actor => !actor.summonOwner);
    const hit = window.patch10Events.find(event => event.type === 'hit' && event.damage > 0 &&
      allies.some(actor => actor.id === event.from) && targets.some(actor => actor.id === event.id));
    if (!hit) return;
    return {
      hit: hit.damage,
      faction: allies[0].faction,
      rig: scene.rigs.some(rig => rig.actor.id === hit.from),
      friendlyHits: window.patch10Events.filter(event => event.type === 'hit' && event.id === world.player.id &&
        allies.some(actor => actor.id === event.from)).length
    };
  })()`, 'Summoned allies should hit an enemy after receiving keyboard input');
  assert.equal(hit.faction, 'player');
  assert.equal(hit.rig, true);
  assert.equal(hit.friendlyHits, 0);
  await returnToTitle();
  return { start, hit };
}

async function checkBoss() {
  const start = await evaluate(`(() => {
    const { world, scene } = window.__ember;
    document.querySelector('[name="witch-player"][value="normal"]').click();
    document.querySelector('#summoner-boss-button').click();
    window.patch10Events.length = 0;
    const boss = world.enemies.find(actor => actor.summonerBoss);
    return { hp: boss?.hp, rig: scene.rigs.some(rig => rig.actor === boss), summoner: Boolean(world.player.summonerPlayer) };
  })()`);
  assert.ok(start.hp > 0);
  assert.equal(start.rig, true);
  assert.equal(start.summoner, false);
  const summons = await until(`(() => {
    const { world, scene } = window.__ember;
    const boss = world.enemies.find(actor => actor.summonerBoss);
    const minions = world.enemies.filter(actor => actor.summonOwner === boss);
    if (!minions.length || !minions.every(actor => scene.rigs.some(rig => rig.actor === actor))) return;
    return { count: minions.length, playerHp: world.player.hp };
  })()`, 'The summoner boss should summon its own visible minions');
  const screen = await send('Page.captureScreenshot', { format: 'png' }, page);
  await writeFile(path.join(path.dirname(output), 'summoner-boss.png'), Buffer.from(screen.data, 'base64'));
  const minionHit = await until(`(() => {
    const { world } = window.__ember;
    const boss = world.enemies.find(actor => actor.summonerBoss);
    const minions = world.enemies.filter(actor => actor.summonOwner === boss);
    return window.patch10Events.find(event => event.type === 'hit' && event.id === world.player.id &&
      event.damage > 0 && minions.some(actor => actor.id === event.from))?.damage;
  })()`, 'The summoner boss minion should damage the player');
  return { start, summons, minionHit };
}

async function checkStatic() {
  assert.equal(await evaluate('typeof window.__ember'), 'undefined');
  const battle = await evaluate(`(() => {
    document.querySelector('#npc-team-battle-button').click();
    const panel = document.querySelector('#npc-team-battle-status');
    return { hidden: panel.hidden, status: panel.textContent, draws: window.patch10Draws };
  })()`);
  assert.equal(battle.hidden, false);
  assert.match(battle.status, /20 \/ 40/);
  await until(`window.patch10Draws > ${battle.draws ?? 0}`, 'Production static bundle should draw the NPC battle with WebGL');
  await evaluate(`document.querySelector('#pause-button').click(); document.querySelector('#pause-home').click();
    document.querySelector('#summoner-boss-button').click()`);
  const bossHud = await until(`(() => {
    const panel = document.querySelector('#summoner-boss-hud');
    return !panel.hidden && panel.textContent.includes('420 / 420') && panel.textContent;
  })()`, 'Production static bundle should load the summoner boss mode');
  await evaluate(`document.querySelector('#pause-button').click(); document.querySelector('#pause-home').click();
    document.querySelector('[name="witch-player"][value="summoner"]').click();
    document.querySelector('#start-button').click()`);
  await key('keyDown', 'c', 'KeyC', 67);
  await key('keyUp', 'c', 'KeyC', 67);
  const summoner = await until(`(() => {
    const status = document.querySelector('#summoner-status');
    return !status.hidden && status.textContent.includes('1/2') && status.textContent;
  })()`, 'Production static bundle should cast the summon and update the HUD');
  return { battle, bossHud, summoner, draws: await evaluate('window.patch10Draws') };
}

async function run() {
  if (!checkExport) {
    await mkdir(path.dirname(output), { recursive: true });
    const { build } = await import('vite');
    await build({ root, logLevel: 'error', define: { 'import.meta.env.DEV': 'true' }, build: { outDir: output, emptyOutDir: true } });
    await rename(path.join(output, 'game.html'), path.join(output, 'index.html'));
  }
  const profileRoot = path.resolve(tmpdir());
  const profile = await mkdtemp(path.join(profileRoot, 'ember-patch10-'));
  const browser = launchChrome(profile);
  send = browser.send;
  try {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    ({ sessionId: page } = await send('Target.attachToTarget', { targetId, flatten: true }));
    await send('Target.activateTarget', { targetId });
    await send('Page.enable', {}, page);
    await send('Runtime.enable', {}, page);
    await send('Network.enable', {}, page);
    await send('Network.setBlockedURLs', { urls: ['https://fonts.googleapis.com/*', 'https://fonts.gstatic.com/*'] }, page);
    await send('Emulation.setDeviceMetricsOverride', { width: 1080, height: 760, deviceScaleFactor: 1, mobile: false }, page);
    if (checkExport) await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.patch10Draws = 0;
      for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
        const draw = WebGL2RenderingContext.prototype[name];
        WebGL2RenderingContext.prototype[name] = function(...args) { window.patch10Draws++; return draw.apply(this, args); };
      }` }, page);
    const loaded = browser.event('Page.loadEventFired');
    const navigation = await send('Page.navigate', { url: pathToFileURL(path.join(checkExport ? root : output, 'index.html')).href }, page);
    assert.equal(navigation.errorText, undefined);
    await loaded;
    await until('Boolean(document.querySelector("#npc-team-battle-button") && document.querySelector("#summoner-boss-button"))',
      'Both new modes should load from the built game');
    if (checkExport) {
      const result = await checkStatic();
      assert.deepEqual(errors, []);
      console.log(JSON.stringify({ static: result, errors }, null, 2));
      return;
    }
    await evaluate(`(() => {
      window.patch10Events = [];
      const world = window.__ember.world;
      const drainEvents = world.drainEvents.bind(world);
      world.drainEvents = () => {
        const events = drainEvents();
        window.patch10Events.push(...events);
        return events;
      };
    })()`);
    const battle = await checkBattle();
    const summoner = await checkSummoner();
    const boss = await checkBoss();
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ battle, summoner, boss, errors }, null, 2));
  } finally {
    await browser.close();
    assert.equal(path.dirname(profile), profileRoot);
    await rm(profile, { recursive: true, force: true, maxRetries: 3 });
  }
}

run().catch(error => {
  console.error(error, errors);
  process.exitCode = 1;
});
