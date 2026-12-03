const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { existsSync } = require('node:fs');
const { copyFile, mkdir, mkdtemp, rename, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');

const bossSelector = '[data-patch11-boss]';
const hudSelector = '#patch11-boss-hud';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const errors = [];
let chrome;
let page;

function launchChrome(profile) {
  const folders = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean);
  const paths = [...folders.map(dir => join(dir, 'Google', 'Chrome', 'Application', 'chrome.exe')),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'];
  const executable = process.env.PATCH11_CHROME || paths.find(existsSync) || 'google-chrome';
  const flags = ['--headless', '--disable-crashpad-for-testing', '--no-first-run', '--disable-background-networking',
    '--window-size=1280,900', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--remote-debugging-pipe',
    `--user-data-dir=${profile}`];
  if (process.env.PATCH11_CHROME_NO_SANDBOX === '1') flags.push('--no-sandbox');
  const child = spawn(executable, [...flags, 'about:blank'], {
    stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'], windowsHide: true
  });
  const pending = new Map();
  let sequence = 0;
  let buffer = '';
  let stderr = '';
  let stopped;
  function fail(error) {
    stopped = error;
    for (const { reject } of pending.values()) reject(error);
    pending.clear();
  }
  const closed = new Promise(resolve => child.once('close', resolve));
  child.on('error', fail);
  child.on('exit', (code, signal) => fail(new Error(`Chrome exited (${code ?? signal}): ${stderr}`)));
  child.stderr.setEncoding('utf8').on('data', chunk => { stderr = (stderr + chunk).slice(-4000); });
  child.stdio[3].on('error', fail);
  child.stdio[4].setEncoding('utf8').on('data', chunk => {
    buffer += chunk;
    const messages = buffer.split('\0');
    buffer = messages.pop();
    for (const raw of messages) {
      const { id, result, method, params, error } = JSON.parse(raw);
      const call = pending.get(id);
      if (call) {
        pending.delete(id);
        if (error) call.reject(new Error(error.message));
        else call.resolve(result);
      }
      if (method === 'Runtime.exceptionThrown') {
        errors.push(params.exceptionDetails.exception?.description || params.exceptionDetails.text);
      }
      if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
        errors.push(params.args.map(arg => arg.value ?? arg.description).join(' '));
      }
    }
  });
  return {
    send(method, params, sessionId) {
      if (stopped) return Promise.reject(stopped);
      return new Promise((resolve, reject) => {
        const id = ++sequence;
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`${method} timed out: ${stderr}`));
        }, 45000);
        pending.set(id, {
          resolve(result) { clearTimeout(timer); resolve(result); },
          reject(error) { clearTimeout(timer); reject(error); }
        });
        child.stdio[3].write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
      });
    },
    async close() {
      if (child.pid && child.exitCode === null && child.signalCode === null) {
        await this.send('Browser.close').catch(() => child.kill());
      }
      await closed;
    }
  };
}

async function runInGame(operation, ...args) {
  const expression = `(() => {
    const game = document.querySelector('iframe')?.contentWindow ?? globalThis;
    return (${operation})(game, ...${JSON.stringify(args)});
  })()`;
  const { exceptionDetails, result } = await chrome.send('Runtime.evaluate', {
    expression, awaitPromise: true, returnByValue: true, userGesture: true
  }, page);
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
  return result.value;
}

async function until(operation, reason) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const result = await runInGame(operation);
    if (result) return result;
    await wait(40);
  }
  assert.fail(reason);
}

function launchBoss(game, selector, id, hud) {
  const button = [...game.document.querySelectorAll(selector)].find(node => node.dataset.patch11Boss === id);
  button.click();
  const { world, scene, mode } = game.__ember;
  const boss = world.patch11Boss;
  return {
    id: boss?.npcProfile.id,
    mode,
    enemies: world.enemies.length,
    bossIsEnemy: boss === world.enemies[0],
    rendered: scene.rigs.some(rig => rig.actor === boss && rig.root.visible),
    hudVisible: !!game.document.querySelector(hud)?.getClientRects().length,
    titleHidden: game.document.querySelector('#title-screen').hidden,
    hp: boss?.hp,
    maxHp: boss?.maxHp
  };
}

function playBossAttack(game) {
  const { world, scene } = game.__ember;
  const boss = world.patch11Boss;
  const player = world.player;
  const hp = player.hp;
  const input = { move: { x: 0, y: 0 }, held: {}, pressed: { lock: true }, released: {} };
  const attacks = [];
  for (let step = 0; step < 1800 && player.hp >= hp; step++) {
    world.step(1 / 120, input, scene.yaw);
    input.pressed = {};
    for (const event of world.drainEvents()) {
      if (event.type === 'attackStart' && event.id === boss.id) attacks.push(event.kind);
    }
  }
  return { attacks, damage: hp - player.hp, locked: world.lock === boss, fault: world.equipmentFault?.message };
}

function playSignature(game, { outside = false, fullHp = false, preview = false, counter, slot = 0 } = {}) {
  const { world, scene, hud } = game.__ember;
  const boss = world.patch11Boss;
  const player = world.player;
  const definition = boss.npcProfile.signatures[slot];
  const followUp = definition.steps.find(stage => stage.followUp)?.followUp;
  const startGap = (definition.minRange + definition.maxRange) / 2;
  Object.assign(boss, { x: 0, z: 0, angle: 0, brain: 0, patch11SignatureReadyAt: 0, patch11SignatureCursor: slot });
  Object.assign(player, { x: 0, z: startGap, angle: Math.PI, hp: 1000, maxHp: 1000 });
  world.lock = boss;
  world.clock = slot === 0 ? 2 : 4;
  if (definition.phaseAt && !fullHp) boss.hp = Math.floor(boss.maxHp * definition.phaseAt);
  if (followUp === 'guardbreak' && !outside) {
    player.stamina = player.maxStamina * .25;
    player.regenDelay = 10;
  }
  const input = {
    move: { x: 0, y: 0 }, held: { guard: !outside && followUp === 'guardbreak' || counter === 'guard' }, pressed: {}, released: {}
  };
  const tells = [];
  const starts = [];
  const impacts = [];
  const contacts = [];
  const hitsOnBoss = [];
  const cues = [];
  const stageData = [];
  let hitGuard = false;
  let previousCue = '';
  let dodgedStage = -1;
  let started = false;
  let completed = false;
  let usedCounterInput = false;
  let rolls = 0;
  let parries = 0;
  let effectsCleared = false;
  const stepSize = 1 / 120;
  world.drainEvents();
  for (let i = 0; i < 1200 && !world.finished; i++) {
    const current = boss.patch11Signature;
    if (current && outside && dodgedStage !== current.index && (!current.step.zone || current.zone)) {
      player.x = (current.zone?.x ?? boss.x) >= 0 ? -7 : 7;
      player.z = (current.zone?.z ?? boss.z) >= 0 ? -7 : 7;
      dodgedStage = current.index;
    }
    if (current && !outside && followUp === 'blocked' && !usedCounterInput) {
      input.pressed.light = true;
      input.released.light = true;
      usedCounterInput = true;
    }
    if (current && counter === 'sidestep') input.move.x = 1;
    if (current && counter && !usedCounterInput && boss.time >= current.action.windup - .07) {
      if (counter === 'roll') usedCounterInput = world.startRoll(player, { x: 1, z: 0 });
      if (counter === 'parry') {
        input.pressed.parry = true;
        usedCounterInput = true;
      }
    }
    world.step(stepSize, input, scene.yaw);
    input.pressed = {};
    input.released = {};
    const active = boss.patch11Signature;
    const index = active?.index ?? current?.index;
    for (const event of world.drainEvents()) {
      if (event.type === 'patch11Signature' && event.id === boss.id) {
        tells.push({ id: event.signatureId, stageCount: event.stageCount });
      }
      if (!event.signatureId && !active && !current) continue;
      if (event.type === 'attackStart' && event.id === boss.id && event.signatureId) {
        starts.push({ id: event.signatureId, index: event.stageIndex, clock: world.clock, label: event.label });
        stageData[event.stageIndex] = {
          windup: active?.action?.windup ?? boss.data.windup,
          zoneDelay: active?.step.zone?.delay ?? 0
        };
        started = true;
      }
      if (event.type === 'patch11ZoneImpact' && event.signatureId) {
        impacts.push({ id: event.signatureId, index: event.stageIndex, x: event.x, z: event.z,
          radius: event.radius, innerRadius: event.innerRadius ?? 0, clock: world.clock });
      }
      if (event.id === player.id && ['hit', 'guardbreak', 'block'].includes(event.type)) {
        contacts.push({ type: event.type, amount: event.damage ?? 0, index, clock: world.clock });
      }
      if (event.id === boss.id && event.type === 'block') hitGuard = true;
      if (event.id === boss.id && event.type === 'hit') hitsOnBoss.push(event.damage);
      if (event.id === player.id && event.type === 'roll') rolls++;
      if (event.id === player.id && event.type === 'parry') parries++;
    }
    if (preview && active && started && previousCue !== `${active.index}`) {
      hud.update(stepSize, world, scene, true);
      scene.update(stepSize, world.clock, input);
      const panel = game.document.querySelector('#patch11-boss-hud');
      const effect = scene.scene.getObjectByName('patch11-signature-telegraph');
      const zone = active.zone;
      const centered = !zone || Math.hypot(effect.position.x - zone.x, effect.position.z - zone.z) < .00001;
      const geometry = effect?.children[0]?.geometry;
      const areaMatches = !zone || geometry?.parameters.outerRadius === zone.radius;
      const visible = !!effect?.visible && effect.children.some(mesh => mesh.material.opacity > 0);
      cues.push({ id: panel.dataset.signature, stage: panel.dataset.signatureStage, text: panel.textContent,
        visible, centered, areaMatches });
      previousCue = `${active.index}`;
    }
    if (started && !active) {
      completed = true;
      if (preview) {
        scene.update(stepSize, world.clock, input);
        const effect = scene.scene.getObjectByName('patch11-signature-telegraph');
        effectsCleared = !!effect && !effect.visible && !effect.children.length;
      }
      break;
    }
    if (fullHp && world.clock >= 3) break;
  }
  return {
    id: definition.id, label: definition.label, expectedStages: definition.steps.length,
    expectedZones: definition.steps.flatMap((stage, index) => stage.zone ? [index] : []), followUp,
    tells, starts, impacts, contacts, hitsOnBoss, hitGuard, cues, stageData, completed,
    rolls, parries, effectsCleared, fault: world.equipmentFault?.message
  };
}

function restartBoss(game) {
  const doc = game.document;
  const { world } = game.__ember;
  const previous = world.patch11Boss;
  doc.querySelector('#pause-button').click();
  doc.querySelector('#restart-button').click();
  return { id: world.patch11Boss?.npcProfile.id, fresh: world.patch11Boss !== previous, mode: game.__ember.mode };
}

function verifySignatureRun(result, context, { preview = false, outside = false } = {}) {
  assert.equal(result.fault, undefined, context);
  assert.equal(result.tells.length, 1, `${context}: signature tell`);
  assert.equal(result.tells[0].id, result.id, context);
  assert.equal(result.tells[0].stageCount, result.expectedStages, context);
  assert.ok(result.completed, `${context}: finished sequence`);
  const stageCount = outside && result.followUp ? 1 : result.expectedStages;
  assert.deepEqual(result.starts.map(stage => stage.index), Array.from({ length: stageCount }, (_, index) => index),
    `${context}: ${JSON.stringify(result)}`);
  assert.ok(result.starts.every(stage => stage.id === result.id), context);
  if (outside) {
    assert.equal(result.contacts.length, 0, `${context}: out-of-range contact`);
  } else {
    assert.ok(result.contacts.some(contact => contact.amount > 0), `${context}: no attack damage ${JSON.stringify(result)}`);
    if (result.followUp === 'guardbreak') assert.ok(result.contacts.some(contact => contact.type === 'guardbreak'), context);
    if (result.followUp === 'blocked') assert.ok(result.hitGuard && !result.hitsOnBoss.length, context);
  }
  for (const contact of result.contacts) {
    const start = result.starts[contact.index];
    const stage = result.stageData[contact.index];
    assert.ok(start && stage, `${context}: unannounced contact`);
    assert.ok(contact.clock - start.clock + 1 / 120 + 1e-8 >= stage.windup, `${context}: contact before windup`);
  }
  assert.deepEqual(result.impacts.map(impact => impact.index), result.expectedZones.filter(index => index < stageCount), context);
  for (const impact of result.impacts) {
    assert.equal(impact.id, result.id, context);
    assert.ok(Number.isFinite(impact.x) && Number.isFinite(impact.z), context);
    assert.ok(impact.radius > impact.innerRadius && impact.innerRadius >= 0, context);
    const elapsed = impact.clock - result.starts[impact.index].clock;
    const { windup, zoneDelay } = result.stageData[impact.index];
    assert.ok(Math.abs(elapsed - windup - zoneDelay) < 2 / 120, `${context}: zone delay`);
    if (!outside) assert.ok(result.contacts.some(contact => contact.clock === impact.clock && contact.amount > 0), context);
  }
  if (preview) {
    assert.equal(result.cues.length, stageCount, context);
    assert.ok(result.cues.every((cue, index) => cue.id === result.id && Number(cue.stage) === index &&
      cue.text.includes(result.label) && cue.text.includes(result.starts[index].label)),
      `${context}: signature cue ${JSON.stringify(result.cues)}`);
    assert.ok(result.cues.every(cue => cue.visible && cue.centered && cue.areaMatches) && result.effectsCleared,
      `${context}: telegraph geometry ${JSON.stringify(result.cues)}`);
  }
}

function defeatBoss(game) {
  const { world, scene } = game.__ember;
  const boss = world.patch11Boss;
  const player = world.player;
  world.setState(player, 'idle', 0);
  world.setState(boss, 'stagger', 1.2);
  player.x = 0;
  player.z = 1.15;
  player.angle = Math.PI;
  player.stamina = player.maxStamina;
  boss.x = 0;
  boss.z = 0;
  boss.hp = 1;
  boss.angle = 0;
  boss.guard = false;
  world.lock = boss;
  world.hitstop = 0;
  const input = { move: { x: 0, y: 0 }, held: {}, pressed: { light: true }, released: { light: true } };
  for (let step = 0; step < 200 && !world.finished; step++) {
    world.step(1 / 120, input, scene.yaw);
    input.pressed = {};
    input.released = {};
  }
  return { outcome: world.outcome, kills: world.kills, souls: world.souls };
}

function returnToTitle(game, fromResult) {
  const doc = game.document;
  if (fromResult) {
    doc.querySelector('#result-home').click();
  } else {
    doc.querySelector('#pause-button').click();
    doc.querySelector('#pause-home').click();
  }
  const { mode, world } = game.__ember;
  return { mode, hasBoss: Boolean(world.patch11Boss), titleVisible: !doc.querySelector('#title-screen').hidden };
}

async function checkTitle(url, preview) {
  const { errorText } = await chrome.send('Page.navigate', { url }, page);
  assert.equal(errorText, undefined, url);
  await until(game => {
    try {
      return game.__ember?.patch11 && game.document.querySelectorAll('[data-patch11-boss]').length === 10;
    } catch (error) {
      if (error.name !== 'SecurityError') throw error;
      return false;
    }
  }, 'The boss selection should initialize');
  const { ids, previewMode, normalStartVisible, waveVisible, visibleButtons } = await runInGame((game, selector) => {
    const doc = game.document;
    const buttons = [...doc.querySelectorAll(selector)];
    return {
      ids: buttons.map(button => button.dataset.patch11Boss),
      previewMode: doc.body.classList.contains('patch11-preview'),
      normalStartVisible: Boolean(doc.querySelector('#start-button').getClientRects().length),
      waveVisible: Boolean(doc.querySelector('#wave-button').getClientRects().length),
      visibleButtons: buttons.filter(button => button.getClientRects().length).length
    };
  }, bossSelector);
  assert.equal(new Set(ids).size, 10);
  assert.equal(visibleButtons, 10);
  assert.equal(previewMode, preview);
  assert.equal(normalStartVisible, !preview);
  assert.equal(waveVisible, !preview);

  for (const [index, id] of ids.entries()) {
    const start = await runInGame(launchBoss, bossSelector, id, hudSelector);
    assert.equal(start.id, id);
    assert.equal(start.mode, 'play', id);
    assert.equal(start.enemies, 1, id);
    assert.ok(start.bossIsEnemy && start.rendered && start.hudVisible && start.titleHidden, id);
    assert.ok(start.hp > 0 && start.hp === start.maxHp, id);
    if (preview) {
      const combat = await runInGame(playBossAttack);
      assert.ok(combat.attacks.length && combat.damage > 0 && combat.locked, `${id}: ${JSON.stringify(combat)}`);
      assert.equal(combat.fault, undefined, id);
      console.log(`${id}: ${combat.attacks.join(', ')} / ${combat.damage} damage`);
      assert.deepEqual(await runInGame(restartBoss), { id, fresh: true, mode: 'play' });
      verifySignatureRun(await runInGame(playSignature, { preview: true }), `Browser ${id}`, { preview: true });
      for (const slot of [1, 2, 3]) {
        assert.deepEqual(await runInGame(restartBoss), { id, fresh: true, mode: 'play' });
        verifySignatureRun(await runInGame(playSignature, { preview: true, slot }), `Browser ${id} move ${slot}`, { preview: true });
      }
    }
    if (index === 0) {
      const pausedRestart = await runInGame(restartBoss);
      assert.deepEqual(pausedRestart, { id, fresh: true, mode: 'play' });
      assert.deepEqual(await runInGame(defeatBoss), { outcome: 'victory', kills: 1, souls: 0 });
      await until(game => game.__ember.mode === 'result' && !game.document.querySelector('#result').hidden, 'The game should show the battle result');
      const retried = await runInGame(game => {
        const doc = game.document;
        doc.querySelector('#retry-button').click();
        const { world, mode } = game.__ember;
        return { id: world.patch11Boss?.npcProfile.id, ready: world.patch11Boss.hp === world.patch11Boss.maxHp, mode };
      });
      assert.deepEqual(retried, { id, ready: true, mode: 'play' });
      assert.equal((await runInGame(defeatBoss)).outcome, 'victory');
      await until(game => game.__ember.mode === 'result', 'The second battle should reach the result screen');
    }
    assert.deepEqual(await runInGame(returnToTitle, index === 0), { mode: 'title', hasBoss: false, titleVisible: true }, id);
  }
  console.log(`${preview ? 'Boss-only preview' : 'Normal title'}: ${ids.length} bosses, restart, retry and return passed`);
}

async function checkSignatureCombat() {
  const { CombatWorld } = await import('../src/combat/world.js');
  const { installNpcRuntime } = await import('../npc/runtime.js');
  const { installPatch11 } = await import('./patch11.js');
  const { PATCH11_BOSSES } = await import('./roster.js');
  const world = new CombatWorld();
  const app = {
    world,
    scene: { yaw: Math.PI },
    hud: {},
    startMode: mode => world.reset({ mode }),
    home: () => world.reset({})
  };
  installNpcRuntime(app);
  installPatch11(app);
  const game = { __ember: app };
  const ids = new Set();
  for (const profile of PATCH11_BOSSES) {
    app.patch11.start(profile.id);
    const boss = world.patch11Boss;
    world.player.hp = world.player.maxHp = 1000;
    if (profile.signature.phaseAt) boss.hp = Math.floor(boss.maxHp * profile.signature.phaseAt);
    let naturalStart;
    for (let tick = 0; tick < 120 * 10 && !naturalStart && !world.finished; tick++) {
      world.step(1 / 120);
      naturalStart = world.drainEvents().find(event => event.type === 'patch11Signature' && event.id === boss.id);
    }
    assert.equal(naturalStart?.signatureId, profile.signature.id, `A signature must trigger from the default spawn for ${profile.id}`);
    app.patch11.start(profile.id);
    const exposed = playSignature(game);
    ids.add(exposed.id);
    verifySignatureRun(exposed, `Combat ${profile.id}`);
    app.patch11.start(profile.id);
    verifySignatureRun(playSignature(game, { outside: true }), `Out of range ${profile.id}`, { outside: true });
    if (profile.signature.phaseAt) {
      app.patch11.start(profile.id);
      assert.deepEqual(playSignature(game, { fullHp: true }).tells, [], `Phase gate ${profile.id}`);
    }
    assert.equal(profile.signatures.length, 4, profile.id);
    for (const [slot, definition] of profile.signatures.entries()) {
      if (slot === 0) continue;
      app.patch11.start(profile.id);
      const result = playSignature(game, { slot });
      verifySignatureRun(result, definition.id);
      assert.equal(result.expectedStages, 1, definition.id);
      assert.ok(!ids.has(result.id), definition.id);
      ids.add(result.id);
      app.patch11.start(profile.id);
      verifySignatureRun(playSignature(game, { slot, outside: true }), `${definition.id} out of range`, { outside: true });
    }
    app.patch11.start(profile.id);
    verifySignatureRotation(world, profile);
    console.log(`${profile.id}: ${exposed.label}, ${exposed.starts.length} stage(s), ${exposed.impacts.length} zone(s)`);
  }
  assert.equal(ids.size, 40);
  app.patch11.start('amber-cantor');
  const sidestep = playSignature(game, { counter: 'sidestep' });
  verifySignatureRun(sidestep, 'Walking outside the Amber Cantor seal', { outside: true });
  app.patch11.start('amber-cantor');
  const blockedSeal = playSignature(game, { counter: 'guard' });
  assert.deepEqual(blockedSeal.contacts.map(contact => contact.type), ['block'], 'Facing the caster blocks the center of the Amber Cantor seal');
  app.patch11.start('salt-lancer');
  const roll = playSignature(game, { counter: 'roll' });
  verifySignatureRun(roll, 'Rolling across the Salt Lancer thrust', { outside: true });
  assert.equal(roll.rolls, 1);
  app.patch11.start('copper-reaper');
  const parry = playSignature(game, { counter: 'parry' });
  assert.equal(parry.parries, 1);
  assert.deepEqual(parry.starts.map(stage => stage.index), [0], 'Parry interrupts the second Copper Reaper sweep');
  assert.equal(parry.contacts.length, 0);
  console.log('30 additional moves hit within range, miss outside it and rotate through normal boss AI');
  console.log('Walking, guarding, rolling and parrying counter tests passed');
}

function verifySignatureRotation(world, profile) {
  const boss = world.patch11Boss;
  const player = world.player;
  player.hp = player.maxHp = 10000;
  if (profile.signature.phaseAt) boss.hp = Math.floor(boss.maxHp * profile.signature.phaseAt);
  const used = [];
  for (let tick = 0; tick < 120 * 60 && used.length < profile.signatures.length + 1; tick++) {
    if (world.available(boss)) {
      Object.assign(boss, { x: 0, z: 0, angle: 0 });
      Object.assign(player, { x: 0, z: 1.42, angle: Math.PI });
    }
    world.step(1 / 120);
    for (const event of world.drainEvents()) {
      if (event.type === 'patch11Signature' && event.id === boss.id) used.push(event.signatureId);
    }
  }
  assert.deepEqual(used, [...profile.signatures, profile.signature].map(move => move.id), `${profile.id} rotation`);
}

async function checkSignatureMotion() {
  const { createNpcModel } = await import('../npc/model.js');
  const { PATCH11_BOSSES } = await import('./roster.js');
  const poseNames = new Set();
  let stages = 0;
  function sample(model, attack, time) {
    model.pose('attack', time, attack);
    const values = [];
    model.root.traverse(object => {
      if (object.isGroup) values.push(...object.position.toArray(), ...object.quaternion.toArray());
    });
    return values;
  }
  for (const profile of PATCH11_BOSSES) {
    const model = createNpcModel(profile);
    try {
      for (const attack of profile.signatures.flatMap(move => move.steps)) {
        stages++;
        poseNames.add(attack.pose);
        const { pose, ...basicAttack } = attack;
        assert.ok(pose, attack.id);
        let largestDelta = 0;
        const { windup, active, recovery } = attack;
        for (const time of [windup * .3, windup * .68, windup + active * .5, windup + active + recovery * .35]) {
          const ordinary = sample(model, basicAttack, time);
          const signature = sample(model, attack, time);
          for (const [index, value] of signature.entries()) {
            assert.ok(Number.isFinite(value) && Number.isFinite(ordinary[index]), attack.id);
            largestDelta = Math.max(largestDelta, Math.abs(value - ordinary[index]));
          }
        }
        assert.ok(largestDelta > .02, `No distinct signature pose for ${attack.id}`);
      }
    } finally {
      model.dispose();
    }
  }
  assert.equal(poseNames.size, 40);
  console.log(`${stages} signature animation stages differ from the corresponding base motions`);
}

async function checkStaticTitle(url, preview) {
  const { PATCH11_BOSSES } = await import('./roster.js');
  const { errorText } = await chrome.send('Page.navigate', { url }, page);
  assert.equal(errorText, undefined, url);
  await until(game => {
    try {
      return game.document.querySelectorAll('[data-patch11-boss]').length === 10;
    } catch (error) {
      if (error.name !== 'SecurityError') throw error;
      return false;
    }
  }, 'The production boss selection should initialize');
  const result = await runInGame((game, selector, hud) => {
    const doc = game.document;
    const buttons = [...doc.querySelectorAll(selector)];
    const visible = buttons.filter(button => button.getClientRects().length).length;
    const normalButtonVisible = Boolean(doc.querySelector('#start-button').getClientRects().length);
    const fights = buttons.map(button => {
      const name = button.querySelector('span').textContent;
      const description = button.querySelector('small').textContent;
      button.click();
      const bossHud = doc.querySelector(hud);
      const hudName = bossHud.querySelector('strong').textContent;
      const bossHudVisible = Boolean(bossHud.getClientRects().length);
      doc.querySelector('#pause-button').click();
      doc.querySelector('#pause-home').click();
      return { name, description, hudName, bossHudVisible, returnedToTitle: !doc.querySelector('#title-screen').hidden };
    });
    return { visible, normalButtonVisible, fights };
  }, bossSelector, hudSelector);
  assert.equal(result.visible, 10);
  assert.equal(result.normalButtonVisible, !preview);
  assert.equal(result.fights.length, 10);
  for (const [index, fight] of result.fights.entries()) {
    const expected = PATCH11_BOSSES[index];
    assert.ok(fight.bossHudVisible && fight.returnedToTitle, fight.name);
    assert.equal(fight.hudName, fight.name);
    assert.equal(fight.description, preview ? expected.signature.label : expected.style, fight.name);
  }
  console.log(`${preview ? 'Production preview' : 'Production title'}: ${result.fights.length} fights and return to title passed`);
}

async function run() {
  const requestedPort = Number(process.env.PATCH11_QA_PORT ?? 0);
  const staticBuild = process.argv.includes('--static');
  const liveDevServer = process.argv.includes('--dev');
  if (!staticBuild) {
    await checkSignatureCombat();
    await checkSignatureMotion();
    if (process.argv.includes('--combat-only')) return;
  }
  const temporary = await mkdtemp(join(tmpdir(), 'patch11-qa-'));
  const root = resolve(__dirname, '..');
  let server;
  try {
    if (liveDevServer) {
      const { launchPatch11Server } = await import('./patch11.js');
      server = await launchPatch11Server(requestedPort || 5181);
    } else {
      const { build, preview } = await import('vite');
      const outDir = staticBuild ? join(root, 'dist') : join(temporary, 'site');
      if (!staticBuild) {
        await build({ root, logLevel: 'error', define: { 'import.meta.env.DEV': 'true' }, build: { outDir } });
        await rename(join(outDir, 'game.html'), join(outDir, 'index.html'));
        await mkdir(join(outDir, 'patch11'), { recursive: true });
        await copyFile(join(__dirname, 'boss_only_preview.html'), join(outDir, 'patch11', 'boss_only_preview.html'));
      }
      server = await preview({ root, build: { outDir }, preview: { port: requestedPort } });
    }
    const { port } = server.httpServer.address();
    chrome = launchChrome(join(temporary, 'chrome'));
    const { targetId } = await chrome.send('Target.createTarget', { url: 'about:blank' });
    const attachment = await chrome.send('Target.attachToTarget', { targetId, flatten: true });
    page = attachment.sessionId;
    await chrome.send('Runtime.enable', {}, page);
    await chrome.send('Page.enable', {}, page);
    await chrome.send('Network.enable', {}, page);
    await chrome.send('Network.setBlockedURLs', { urls: ['https://fonts.googleapis.com/*', 'https://fonts.gstatic.com/*'] }, page);
    const base = `http://127.0.0.1:${port}`;
    const check = staticBuild ? checkStaticTitle : checkTitle;
    await check(`${base}/patch11/boss_only_preview.html`, true);
    await check(`${base}/${liveDevServer ? 'game' : 'index'}.html`, false);
    assert.deepEqual(errors, []);
  } finally {
    await chrome?.close();
    await server?.close();
    await rm(temporary, { recursive: true, force: true, maxRetries: 4, retryDelay: 150 });
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
