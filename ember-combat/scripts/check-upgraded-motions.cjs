const {app, BrowserWindow} = require('electron');
const {readFile, writeFile, mkdir, rename} = require('node:fs/promises');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'qa/screenshots/motion-upgrade');
let win;
const js = code => win.webContents.executeJavaScript(code, true);
const settle = () => js('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
async function run() {
  const before = JSON.parse(await readFile(path.join(root, '../reference/knight-motion-grades.json'), 'utf8'));
  const rows = before.rows.filter(r => (r.beforeScore ?? r.score) !== null && (r.beforeScore ?? r.score) < 60).map(r => ({
    ...r,
    score: r.beforeScore ?? r.score
  }));
  if (rows.length !== 27) {
    throw new Error('Expected the original 27 targets');
  }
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
    show: false,
    width: 1440,
    height: 1000,
    webPreferences: {
      offscreen: true,
      backgroundThrottling: false,
      partition: 'motion-upgrade',
      sandbox: true,
      contextIsolation: true
    }
  });
  await win.loadFile(path.join(buildDir, 'index.html'));
  await settle();
  const groups = {};
  for (const row of rows) {
    await js(`(()=>{window.__ember.enemyPreview.open(${ JSON.stringify(row.type) });const s=document.getElementById('enemy-attack');s.value=${ JSON.stringify(row.id) };s.dispatchEvent(new Event('change'));window.__ember.enemyPreview.setPaused(true);})()`);
    await settle();
    const images = [];
    for (const phase of ['prepare', 'contact', 'recover']) {
      await js(`(()=>{const e=window.__ember.world.enemies[0],d=e.data;window.__ember.enemyPreview.previewTime=${ phase === 'prepare' ? 'd.windup*.7' : phase === 'contact' ? 'd.windup+d.active*.5' : 'd.windup+d.active+d.recovery*.5' };})()`);
      await settle();
      const rect = await js(`(()=>{const r=document.getElementById('enemy-stage').getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),width:Math.round(r.width),height:Math.round(r.height)};})()`);
      const pic = (await win.webContents.capturePage(rect)).resize({ height: 230 });
      images.push(pic.toDataURL());
      await writeFile(path.join(out, `${ row.type }-${ row.id }-${ phase }.png`), pic.toPNG());
    }
    (groups[row.type] ??= []).push({
      ...row,
      images
    });
  }
  for (const [type, items] of Object.entries(groups)) {
    const html = `<html><style>body{margin:0;background:#182021;color:#eee;font:13px sans-serif}section{display:flex;border-bottom:1px solid #555;height:250px;align-items:center}p{width:170px;padding:8px}img{height:230px;margin:5px}small{display:block;color:#bea775}</style><body>${ items.map(r => `<section><p>${ r.enemy }<br>${ r.attack }<small>左:溜め 中:判定 右:後隙<br>変更前 ${ r.score }点</small></p>${ r.images.map(i => `<img src="${ i }">`).join('') }</section>`).join('') }</body></html>`;
    win.setContentSize(900, items.length * 250);
    await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    await settle();
    await writeFile(path.join(out, `${ type }-sheet.png`), (await win.webContents.capturePage()).toPNG());
  }
  await writeFile(path.join(root, 'qa/knight-motion-upgrade-visual.json'), JSON.stringify({
    targets: rows.map(({type, id, score}) => ({
      type,
      id,
      before: score
    })),
    captures: rows.length * 3,
    phases: ['prepare', 'contact', 'recover'],
    sheets: Object.keys(groups)
  }, null, 2));
  console.log(`Captured ${ rows.length } motions / ${ rows.length * 3 } poses`);
}
app.whenReady().then(run).then(() => app.exit(0)).catch(e => {
  console.error(e);
  app.exit(1);
});
