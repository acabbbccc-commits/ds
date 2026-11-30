import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, isAbsolute, join, relative, resolve } from 'node:path';
import { promisify } from 'node:util';
import { eventually, pageTarget } from './devtools.mjs';

const runFile = promisify(execFile);
const appId = 'com.embercombat.study';

async function run(exe, args, timeout = 25_000) {
  try {
    const { stdout, stderr } = await runFile(exe, args, { timeout, windowsHide: true });
    return [stdout, stderr].filter(Boolean).join('\n').trim();
  } catch (error) {
    const details = [error.stdout, error.stderr].filter(Boolean).join('\n').trim() || error.message;
    throw new Error(`${exe} ${args.join(' ')}\n${details}`);
  }
}

export async function openAndroid(root, serial) {
  const apk = join(root, 'output', 'EMBER-Combat-Study-debug.apk');
  if (!existsSync(apk)) throw new Error('Debug APK is missing. Run build-apk.bat first.');

  const sdkLocations = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Android', 'Sdk')
  ].filter(Boolean);
  const adb = sdkLocations.map(sdk => join(sdk, 'platform-tools', 'adb.exe')).find(existsSync) ?? 'adb.exe';
  const devices = await run(adb, ['devices', '-l']);
  const ready = devices.split(/\r?\n/).map(line => line.match(/^(\S+)\s+device(?:\s|$)/)?.[1]).filter(Boolean);
  if (!serial && ready.length > 1) throw new Error('Multiple Android devices found. Pass --serial SERIAL.');
  serial ||= ready[0];
  if (!ready.includes(serial)) throw new Error(`No selected Android device is ready. Start an emulator or connect an authorized USB debugging device.\n${devices}`);
  const device = (args, timeout) => run(adb, ['-s', serial, ...args], timeout);

  console.log(`Installing the debug APK on ${serial}`);
  const installation = await device(['install', '-r', apk], 180_000);
  if (!/\bSuccess\b/.test(installation)) throw new Error(`APK installation failed:\n${installation}`);
  await device(['shell', 'am', 'force-stop', appId]);
  const launch = await device(['shell', 'am', 'start', '-n', `${appId}/.MainActivity`]);
  if (/Error:/i.test(launch)) throw new Error(`App launch failed:\n${launch}`);

  const pid = await eventually('the Android app process', async () => {
    const result = await device(['shell', 'pidof', appId]).catch(() => '');
    return result.match(/^\d+\b/)?.[0];
  }, 30_000);
  const port = await device(['forward', 'tcp:0', `localabstract:webview_devtools_remote_${pid}`]);
  if (!/^\d+$/.test(port)) throw new Error(`Unexpected adb forward result: ${port}`);
  const close = () => device(['forward', '--remove', `tcp:${port}`]);
  try {
    const target = await pageTarget(port, entry => entry.type === 'page' && /^https?:/.test(entry.url));
    return { target, close, description: `Android WebView (${serial})` };
  } catch (error) {
    await close().catch(() => {});
    throw error;
  }
}

const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.woff2': 'font/woff2'
};

async function serveBuild(folder) {
  const server = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      const file = resolve(folder, pathname === '/' ? 'index.html' : `.${pathname}`);
      const fromRoot = relative(folder, file);
      if (isAbsolute(fromRoot) || fromRoot.startsWith('..')) {
        response.writeHead(403).end();
        return;
      }
      const content = await readFile(file);
      const contentType = mimeTypes[extname(file)] ?? 'application/octet-stream';
      response.writeHead(200, { 'Content-Type': contentType }).end(content);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return server;
}

export async function openDesktop(root, output) {
  const folder = join(root, 'www');
  if (!existsSync(join(folder, 'index.html'))) {
    throw new Error('The mobile web build is missing. Run npm run build:web in going_mobile first.');
  }
  const browserLocations = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean);
  const chromium = process.env.CHROME_PATH || browserLocations.flatMap(directory => [
    join(directory, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    join(directory, 'Microsoft', 'Edge', 'Application', 'msedge.exe')
  ]).find(existsSync);
  if (!chromium) throw new Error('Set CHROME_PATH to your Chrome or Edge executable for --web.');

  const profile = await mkdtemp(join(output, '.chromium-'));
  const server = await serveBuild(folder);
  const url = `http://127.0.0.1:${server.address().port}/`;
  const browser = spawn(chromium, [
    '--headless=new', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    `--user-data-dir=${profile}`, url
  ], { windowsHide: true, stdio: 'ignore' });
  let startupFailure;
  const exited = new Promise(resolve => {
    browser.once('error', error => {
      startupFailure = error;
      resolve();
    });
    browser.once('exit', () => resolve());
  });
  const close = async () => {
    server.closeAllConnections();
    server.close();
    browser.kill();
    await exited;
    if (dirname(resolve(profile)) === resolve(output) && profile.startsWith(join(output, '.chromium-'))) {
      await rm(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 });
    }
  };
  try {
    const port = await eventually('the desktop Chromium DevTools port', async () => {
      if (startupFailure) throw startupFailure;
      if (browser.exitCode !== null) throw new Error(`Chromium exited with code ${browser.exitCode}`);
      const config = await readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '');
      return config.match(/^\d+/)?.[0];
    }, 30_000);
    const target = await pageTarget(port, entry => entry.type === 'page' && entry.url.startsWith(url));
    return { target, close, description: 'Desktop Chromium emulating mobile touch' };
  } catch (error) {
    await close().catch(() => {});
    throw error;
  }
}
