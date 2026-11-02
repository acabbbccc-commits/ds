import { validateCatalog } from '../src/combat/equipment-validation.js';
import {
  readFile,
  readdir,
  writeFile
} from 'node:fs/promises';
import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url);
const out = new URL('../qa/equipment-motion/', import.meta.url);
const earlierFiles = {
  'src\\ui\\equipment-lab.js': 'prior-equipment-lab.js',
  'src\\combat\\equipment-validation.js': 'prior-equipment-validation.js'
};
const laterFiles = {
  'src\\combat\\world.js': 'prior-equipment-world.js',
  'src\\render\\rig.js': 'prior-grip-rig.js',
  'src\\render\\motion-registry.js': 'prior-grip-motion-registry.js',
  'src\\render\\knight-motion.js': 'prior-grip-knight-motion.js'
};
const overrides = {};
for (const [path, file] of Object.entries({
    ...earlierFiles,
    ...laterFiles
  })) {
  overrides[path] = await readFile(new URL(file, out));
}
async function sourceHash(stage) {
  const h = createHash('sha256');
  async function walk(dir) {
    for (const entry of (await readdir(dir, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      const url = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dir);
      if (entry.isDirectory()) {
        await walk(url);
      } else {
        const relative = decodeURIComponent(url.pathname.slice(root.pathname.length)).replaceAll('/', '\\');
        h.update(relative);
        h.update((stage === 'earliest' || stage === 'middle' && Object.hasOwn(laterFiles, relative)) && overrides[relative] ? overrides[relative] : await readFile(url));
      }
    }
  }
  await walk(new URL('src/', root));
  return h.digest('hex');
}
const currentSourceHash = await sourceHash('current');
const reconstructedEarlierHash = await sourceHash('earliest');
const reconstructedMiddleHash = await sourceHash('middle');
const input = JSON.parse(await readFile(new URL('browser-input-sword.json', out), 'utf8'));
const middle = JSON.parse(await readFile(new URL('browser-input-middle-sword.json', out), 'utf8'));
const result = {
  currentSourceHash,
  reconstructedEarlierHash,
  reconstructedMiddleHash,
  inputSourceHash: input.engine.sourceHash,
  middleInputSourceHash: middle.engine.sourceHash,
  verified: [currentSourceHash, reconstructedEarlierHash].includes(input.engine.sourceHash) && [currentSourceHash, reconstructedMiddleHash].includes(middle.engine.sourceHash),
  normalCatalogOwnReferencesVerified: !!validateCatalog(),
  historicallyChangedFiles: Object.keys(overrides).map(p => p.replaceAll('\\', '/')),
  reason: input.engine.sourceHash === currentSourceHash && middle.engine.sourceHash === currentSourceHash ? 'Both final native-input builds match the current source hash. Historical reconstruction hashes are retained for audit only; final success does not rely on extrapolating earlier input evidence.' : 'Documented historical changes comprise UI labels, own-property validation, an HP/stamina cap, and renderer-only grip/mount layering. Older frame timings describe their respective builds, not the final renderer.'
};
await writeFile(new URL('verification-scope.json', out), JSON.stringify(result, null, 2) + '\n');
if (!result.verified) {
  throw new Error('More source changed than the documented QA scope');
}
console.log(result);
