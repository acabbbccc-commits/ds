const { app, BrowserWindow } = require('electron');
const { mkdtemp, rename, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');

app.whenReady().then(async () => {
  let win;
  try {
    const root = path.resolve(__dirname, '..');
    const outDir = await mkdtemp(path.join(tmpdir(), 'ember-combat-balance-'));
    const { build } = await import('vite');
    await build({ root, logLevel: 'error', define: { 'import.meta.env.DEV': 'true' }, build: { outDir, emptyOutDir: true } });
    await rename(path.join(outDir, 'game.html'), path.join(outDir, 'index.html'));
    win = new BrowserWindow({ show: false, width: 1440, height: 1000, webPreferences: { backgroundThrottling: false, offscreen: true } });
    const errors = [];
    win.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message); });
    await win.loadFile(path.join(outDir, 'index.html'));
    const result = await win.webContents.executeJavaScript(`(async () => {
      for (let i = 0; i < 100 && !window.__ember?.world; i++) await new Promise(resolve => setTimeout(resolve, 50));
      const e = window.__ember;
      const w = e.world;
      const progress = e.progression;
      const card = document.querySelector('[data-enemy-preview="balderSword"] small').textContent;
      progress.data.weaponLevels.axe = 3;
      document.getElementById('weapon-select').value = 'axe';
      document.getElementById('weapon-select').dispatchEvent(new Event('change', { bubbles: true }));
      const selectedAR = document.getElementById('stat-ar').textContent;
      progress.data.armor = 'havel'; progress.data.ring = 'favor';
      document.getElementById('apply-loadout').click(); w.aiFrozen = true;
      const armored = { hp: w.player.maxHp, ar: w.weaponAR(w.player) };
      w.player.hp = w.player.maxHp / 2;
      w.equip(w.player, { armorSet: 'knight' });
      const switched = { hp: w.player.hp, maxHp: w.player.maxHp };
      e.home();
      const resetAR = document.getElementById('stat-ar').textContent;
      const witch = document.querySelector('[name="witch-player"][value="witch"]');
      witch.checked = true; witch.dispatchEvent(new Event('change', { bubbles: true }));
      e.start(); w.aiFrozen = true;
      const witchVitals = { maxHp: w.player.maxHp, ar: w.weaponAR(w.player) };
      w.player.hp = w.player.maxHp / 2;
      w.equip(w.player, { armorSet: 'knight' });
      const witchSwitched = { hp: w.player.hp, maxHp: w.player.maxHp };
      e.home();
      const normal = document.querySelector('[name="witch-player"][value="normal"]');
      if (normal) { normal.checked = true; normal.dispatchEvent(new Event('change', { bubbles: true })); }
      e.progressionMenu.selectTab('equipment');
      e.progressionMenu.refresh();
      e.progressionMenu.refreshEquipment();
      return { card, selectedAR, resetAR, armored, switched, witchVitals, witchSwitched, equipment: document.getElementById('equipment-stats').textContent, patch5: !!e.patch5 };
    })()`);
    assert.match(result.card, /HP 150 \/ 230/);
    assert.equal(result.selectedAR, '14.4');
    assert.equal(result.resetAR, '14.4');
    assert.deepEqual(result.armored, { hp: 324, ar: 14.4 });
    assert.deepEqual(result.switched, { hp: 72, maxHp: 144 });
    assert.deepEqual(result.witchVitals, { maxHp: 81, ar: 43 });
    assert.deepEqual(result.witchSwitched, { hp: 18, maxHp: 36 });
    assert.equal(result.patch5, false);
    assert.ok(!/NaN|undefined|物理防御/.test(result.equipment));
    assert.deepEqual(errors, []);
    await writeFile(path.join(root, 'qa/combat-balance-runtime.json'), JSON.stringify({ ...result, errors }, null, 2) + '\n');
    console.log(JSON.stringify(result));
    win.destroy();
    app.exit(0);
  } catch (error) {
    console.error(error);
    if (win) win.destroy();
    app.exit(1);
  }
});
