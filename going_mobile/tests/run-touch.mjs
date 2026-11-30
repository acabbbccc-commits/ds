import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { connectDevTools } from './devtools.mjs';
import { openAndroid, openDesktop } from './platforms.mjs';
import { scenarios } from './touch-scenarios.mjs';
import { touchPage } from './touch-page.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

async function run() {
  const { values } = parseArgs({ options: {
    web: { type: 'boolean' },
    serial: { type: 'string' },
    help: { type: 'boolean' }
  } });
  if (values.help) {
    console.log('test-touch.bat [--serial SERIAL | --web]');
    return;
  }
  if (values.web && values.serial) throw new Error('Use --serial for Android tests.');
  if (Number(process.versions.node.split('.')[0]) < 22) throw new Error('Node.js 22 or newer is required.');

  const output = join(root, 'output', values.web ? 'test-web' : 'test-android');
  const results = { target: values.web ? 'Desktop Chromium' : 'Android WebView', passed: false, viewport: null, cases: [], errors: [] };
  const started = Date.now();
  await mkdir(output, { recursive: true });
  await rm(join(output, 'failure.png'), { force: true });
  let platform;
  let devtools;
  let page;
  let storage;
  let activeCase = 'startup';
  try {
    platform = values.web ? await openDesktop(root, output) : await openAndroid(root, values.serial ?? process.env.ANDROID_SERIAL);
    results.target = platform.description;
    devtools = await connectDevTools(platform.target.webSocket);
    results.errors = devtools.errors;
    const { send } = devtools;
    await send('Runtime.enable');
    await send('Page.enable');
    if (values.web) {
      await send('Emulation.setDeviceMetricsOverride', {
        width: 740, height: 360, deviceScaleFactor: 1, mobile: true,
        screenOrientation: { type: 'landscapePrimary', angle: 90 }
      });
      await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    }
    const url = new URL(platform.target.url);
    url.searchParams.set('mobileTest', '1');
    const navigation = await send('Page.navigate', { url: url.href });
    if (navigation.errorText) throw new Error(navigation.errorText);
    page = touchPage(devtools);
    await page.check('the game, mobile controls and test context', () =>
      new URLSearchParams(location.search).get('mobileTest') === '1' &&
      window.__ember?.patch10 && document.querySelector('#mobile-controls') !== null);
    results.viewport = await page.evaluate(() => ({
      width: innerWidth, height: innerHeight, pixelRatio: devicePixelRatio, touches: navigator.maxTouchPoints
    }));
    if (results.viewport.touches < 1 || results.viewport.width <= results.viewport.height) {
      throw new Error(`A landscape touch viewport is required: ${JSON.stringify(results.viewport)}`);
    }
    storage = await page.evaluate(() => Object.keys(localStorage).map(key => [key, localStorage.getItem(key)]));
    console.log(`${results.target}, ${results.viewport.width} × ${results.viewport.height}`);
    await scenarios(page, async (name, exercise) => {
      activeCase = name;
      const start = Date.now();
      await exercise();
      results.cases.push({ name, passed: true, milliseconds: Date.now() - start });
      console.log(`PASS ${name}`);
    });
    activeCase = 'page exceptions';
    if (results.errors.length) throw new Error(results.errors.join('\n'));
    results.passed = true;
  } catch (error) {
    results.cases.push({ name: activeCase, passed: false, error: error.message });
    if (page) {
      results.game = await page.evaluate(() => {
        const app = window.__ember;
        return {
          mode: app?.mode,
          playerState: app?.world.player.state,
          layout: document.querySelector('#mobile-controls')?.dataset.layout,
          recentEvents: window.__mobileTouchEvents?.slice(-10)
        };
      }).catch(() => undefined);
    }
    if (devtools) {
      try {
        const { data } = await devtools.send('Page.captureScreenshot', { format: 'png' });
        await writeFile(join(output, 'failure.png'), Buffer.from(data, 'base64'));
        results.screenshot = 'failure.png';
      } catch {
        // WebView screenshot support depends on the device compositor.
      }
    }
    console.error(`FAIL ${activeCase}: ${error.message}`);
  } finally {
    if (storage) {
      await page.evaluate(entries => {
        const original = new Map(entries);
        for (const key of Object.keys(localStorage)) {
          if (!original.has(key)) localStorage.removeItem(key);
        }
        for (const [key, value] of original) {
          if (localStorage.getItem(key) !== value) localStorage.setItem(key, value);
        }
      }, storage).catch(error => {
        results.passed = false;
        results.errors.push(`Could not restore saved game data: ${error.message}`);
      });
    }
    devtools?.close();
    await platform?.close().catch(error => console.error(`Could not close the test connection: ${error.message}`));
    results.milliseconds = Date.now() - started;
    await writeFile(join(output, 'results.json'), `${JSON.stringify(results, null, 2)}\n`);
    console.log(`Results: ${join(output, 'results.json')}`);
  }
  if (!results.passed) process.exitCode = 1;
}

run().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
