const { app, BrowserWindow } = require('electron');
const { writeFile, mkdir, rename } = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.whenReady().then(async () => {
  const root = path.resolve(__dirname, '..');
  const { build } = await import('vite');
  const { isolateWitchRegression } = require('./witch-regression.cjs');
  const out = path.join(root, 'qa/screenshots/witch-audio/app');
  await build({ plugins: [isolateWitchRegression()], root, logLevel: 'error', define: { 'import.meta.env.DEV': 'true' }, build: { outDir: out } });
  await rename(path.join(out, 'game.html'), path.join(out, 'index.html'));
  const win = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false } });
  await win.loadFile(path.join(out, 'index.html'));
  const result = await win.webContents.executeJavaScript(`(async () => {
    const a = window.__ember;
    for (let i = 0; i < 200 && !window.__emberBoss; i++) await new Promise(resolve => setTimeout(resolve, 25));
    const boss = window.__emberBoss;
    if (!boss) throw new Error('Boss installation timed out');
    for (let i = 0; i < 200 && !a.witchPlayer; i++) await new Promise(resolve => setTimeout(resolve, 25));
    if (!a.witchPlayer) throw new Error('Player patch installation timed out');
    await a.sound.unlock();
    a.sound.master.gain.value = 0;
    window.requestAnimationFrame = () => 0;
    const starts = [];
    const play = a.sound.playSample.bind(a.sound);
    a.sound.playSample = (name, offset) => {
      const ok = play(name, offset);
      if (ok && name.startsWith('witch:')) starts.push(name);
      return ok;
    };
    const checks = [];
    for (let index = 0; index < 10; index++) {
      a.home();
      boss.start();
      a.world.resolveHit = () => {};
      boss.forcePattern(index);
      a.world.drainEvents();
      const before = starts.length;
      for (let frame = 0; frame < 600; frame++) {
        a.world.step(1 / 120);
        for (const event of a.world.drainEvents()) a.sound.play(event);
        if (['breather', 'opening'].includes(boss.snapshot().stage)) break;
      }
      checks.push({ pattern: boss.patterns[index].id, starts: starts.slice(before) });
    }
    a.home();
    document.querySelector('[name="witch-player"][value="witch"]').click();
    const frame = { move: { x: 0, y: 0 }, held: {}, pressed: {}, released: {} };
    const resetPlayer = (ascended = false) => {
      a.start();
      a.world.aiFrozen = true;
      a.world.equipmentPaused = false;
      if (ascended) for (let i = 0; i < 3; i++) a.world.emit('parry', a.world.player);
      a.world.drainEvents();
    };
    const advance = ticks => {
      for (let i = 0; i < ticks; i++) {
        a.world.step(1 / 120, frame, 0);
        for (const event of a.world.drainEvents()) a.sound.play(event);
      }
    };
    const playerChecks = [];
    for (const pattern of boss.patterns) {
      resetPlayer();
      const before = starts.length;
      if (!a.witchPlayer.startSpell(pattern.id)) throw new Error('Player spell failed: ' + pattern.id);
      advance(600);
      playerChecks.push({ pattern: pattern.id, starts: starts.slice(before) });
    }
    const ascendedChecks = [];
    for (const pattern of ['astral', 'scythe']) {
      resetPlayer(true);
      const before = starts.length;
      if (!a.witchPlayer.startSpell(pattern)) throw new Error('Ascended spell failed');
      advance(600);
      ascendedChecks.push({ pattern, starts: starts.slice(before) });
    }
    const criticalChecks = [];
    for (const pattern of ['scythe', 'lance', 'hammer']) {
      resetPlayer();
      const w = a.world, p = w.player, enemy = w.enemies[0];
      Object.assign(p, { x: 0, z: 0, angle: 0 });
      Object.assign(enemy, { x: 0, z: 1.2, angle: Math.PI, hp: 10000, maxHp: 10000 });
      w.comboState.enabled = false;
      w.setState(enemy, 'parried', 3, { parriedBy: p.id });
      const before = starts.length;
      if (!a.witchPlayer.startSpell(pattern) || p.state !== 'critical') throw new Error('Critical failed');
      advance(250);
      criticalChecks.push({ pattern, starts: starts.slice(before) });
    }
    resetPlayer();
    let before = starts.length;
    a.witchPlayer.startSpell('astral');
    advance(60);
    a.world.setState(a.world.player, 'idle');
    advance(500);
    const cancelled = starts.slice(before);
    resetPlayer();
    before = starts.length;
    a.witchPlayer.startSpell('thunder');
    advance(144);
    a.world.setState(a.world.player, 'idle');
    advance(500);
    const remainingThunder = starts.slice(before);
    a.home();
    return { checks, playerChecks, ascendedChecks, criticalChecks, cancelled, remainingThunder, samples: [...a.sound.samples].filter(([name]) => name.startsWith('witch:')).map(([name, buffer]) => ({ name, duration: buffer.duration, channels: buffer.numberOfChannels, sampleRate: buffer.sampleRate })) };
  })()`);
  const counts = [5, 3, 5, 4, 3, 6, 4, 1, 1, 1];
  assert.equal(result.samples.length, 10);
  for (const checks of [result.checks, result.playerChecks]) {
    for (const [index, check] of checks.entries()) {
      assert.equal(check.starts.length, counts[index], check.pattern);
      assert.ok(check.starts.every(name => name === `witch:${check.pattern}`));
    }
  }
  const occurrences = values => values.reduce((map, name) => ({ ...map, [name]: (map[name] || 0) + 1 }), {});
  assert.deepEqual(occurrences(result.ascendedChecks[0].starts), { 'witch:astral': 5, 'witch:thunder': 4, 'witch:prism': 4 });
  assert.deepEqual(occurrences(result.ascendedChecks[1].starts), { 'witch:scythe': 1, 'witch:lance': 1 });
  for (const check of result.criticalChecks) assert.deepEqual(check.starts, [`witch:${check.pattern}`]);
  assert.deepEqual(result.cancelled, []);
  assert.deepEqual(result.remainingThunder, ['witch:thunder']);
  for (const sample of result.samples) {
    assert.equal(sample.channels, 2);
    assert.ok(sample.duration > .3 && sample.duration < 2);
  }
  await mkdir(path.join(root, 'qa'), { recursive: true });
  await writeFile(path.join(root, 'qa/witch-audio-runtime.json'), JSON.stringify(result, null, 2));
  console.log('Built file:// Web Audio: all ten boss/player attacks, ascended companion spells/melee, three critical attacks and cancellation audio passed.');
  app.quit();
}).catch(error => {
  console.error(error);
  app.exit(1);
});
