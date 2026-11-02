const {app, BrowserWindow} = require('electron');
const {mkdir, writeFile, rename} = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'qa', 'player-weapon-inputs');
const cases = {
  blackKnightSword: ['blackKnight', 'combo', 'pound', 'golf', 'stab'],
  balderSideSword: ['balderSword', 'thrust', 'doubleThrust', 'doubleSlash', 'tripleSlash'],
  rapier: ['balderRapier', 'quickThrust', 'quickThrust', 'doubleThrust', 'doubleThrust'],
  heavyKnightMace: ['heavyMace', 'swing', 'doubleSwing', 'slam', 'charge'],
  heavyKnightGreatsword: ['heavyGreatsword', 'swing', 'doubleSwing', 'slam', 'charge'],
  silverKnightSword: ['silverSword', 'thrust', 'rightSlash', 'runningSlash', 'tripleSlash'],
  silverKnightSpear: ['silverSpear', 'lunge', 'triplePoke', 'spin', 'spinThrust']
};
let win;
const evidence = [];
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const js = code => win.webContents.executeJavaScript(code, true);
async function run() {
  await mkdir(out, { recursive: true });
  const {build} = await import('vite');
  const buildDir = path.join(out, 'app');
  await build({
    root,
    logLevel: 'error',
    define: { 'import.meta.env.DEV': 'true' },
    build: {
      outDir: buildDir,
      emptyOutDir: true
    }
  });
  await rename(path.join(buildDir, 'game.html'), path.join(buildDir, 'index.html'));
  win = new BrowserWindow({
    width: 1280,
    height: 900,
    show: false,
    webPreferences: {
      offscreen: true,
      backgroundThrottling: false,
      partition: 'player-weapon-input-check'
    }
  });
  await win.loadFile(path.join(buildDir, 'index.html'));
  await wait(600);
  win.webContents.focus();
  await js('window.__ember.start();window.__ember.world.aiFrozen=true;for(const e of window.__ember.world.enemies){e.x=9;e.z=-9;e.hp=e.maxHp=100000;}');
  await wait(300);
  for (const [weapon, [prefix, ...moves]] of Object.entries(cases)) {
    for (let i = 0; i < 4; i++) {
      await js(`(()=>{const w=window.__ember.world;w.setState(w.player,'idle');w.equip(w.player,{weapon:${ JSON.stringify(weapon) },twoHand:false});w.player.stamina=1000;w.player.hp=w.player.maxHp;})()`);
      const keyCode = i < 2 ? 'J' : 'K';
      win.webContents.sendInputEvent({
        type: 'keyDown',
        keyCode
      });
      await wait(i % 2 ? 480 : 75);
      win.webContents.sendInputEvent({
        type: 'keyUp',
        keyCode
      });
      await wait(65);
      const actual = await js('window.__ember.world.player.data.moveId');
      if (actual !== `${ prefix }.${ moves[i] }`) {
        console.log(await js('JSON.stringify({mode:window.__ember.mode,state:window.__ember.world.player.state,holds:window.__ember.world.attackHolds,history:window.__ember.input.history.slice(-8),keys:[...window.__ember.input.keys],clock:window.__ember.world.clock})'));
      }
      assert.equal(actual, `${ prefix }.${ moves[i] }`, `${ weapon } input ${ i }`);
      evidence.push({
        weapon,
        input: i,
        moveId: actual
      });
    }
    assert.equal(await js('document.getElementById("weapon-icon").dataset.weapon'), weapon);
    await writeFile(path.join(out, `${ weapon }.png`), (await win.webContents.capturePage()).toPNG());
  }
  await js('(()=>{const w=window.__ember.world;w.setState(w.player,\'idle\');w.equip(w.player,{weapon:\'balderSideSword\',twoHand:true});w.player.stamina=1000;})()');
  win.webContents.sendInputEvent({
    type: 'keyDown',
    keyCode: 'J'
  });
  await wait(75);
  win.webContents.sendInputEvent({
    type: 'keyUp',
    keyCode: 'J'
  });
  await wait(65);
  assert.equal(await js('window.__ember.world.player.data.moveId'), 'balderSword.heavySlash');
  await js(`(()=>{const panel=document.createElement('div');panel.style='position:fixed;inset:0;z-index:99999;background:#17201f;color:#eee7ce;display:flex;align-items:center;justify-content:center;gap:16px;font:14px sans-serif';document.body.append(panel);${ JSON.stringify(Object.keys(cases)) }.forEach(id=>{const option=document.querySelector('#weapon-select option[value="'+id+'"]');const card=document.createElement('div');card.style='width:155px;text-align:center';const w=window.__ember.world;w.setState(w.player,'idle');w.equip(w.player,{weapon:id});window.__ember.hud.update(0,w,window.__ember.scene,true);const svg=document.getElementById('weapon-icon');card.innerHTML='<svg viewBox="0 0 60 70" width="120" height="140">'+svg.innerHTML+'</svg><p>'+option.textContent.split(' / ')[0]+'</p><svg viewBox="0 0 60 70" width="60" height="70">'+svg.innerHTML+'</svg>';panel.append(card);});})()`);
  await wait(100);
  await writeFile(path.join(out, 'weapon-artwork.png'), (await win.webContents.capturePage()).toPNG());
  await writeFile(path.join(out, 'results.json'), JSON.stringify({
    passed: true,
    keyboardCases: evidence,
    twoHandBalder: true
  }, null, 2));
  console.log('Passed: 28 live tap/hold inputs, two-handed Balder R1, seven HUD icons.');
}
app.whenReady().then(run).then(() => app.exit(0)).catch(error => {
  console.error(error);
  app.exit(1);
});
