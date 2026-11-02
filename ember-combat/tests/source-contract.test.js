import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtemp,
  mkdir,
  writeFile,
  rm
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import {
  basename,
  dirname,
  join,
  resolve
} from 'node:path';
import {
  inspectSourceText,
  verifySourceTree
} from '../scripts/verify-source.mjs';
test('source validation preserves URLs, template strings, regular expressions and an executable hashbang', () => {
  const source = [
    '#!/usr/bin/env node',
    'const url = "https://example.test/path";',
    'const text = `/* text inside a template */`;',
    'const pattern = /\\/\\//;',
    'const fixture = "// comment-shaped test data";'
  ].join('\n');
  assert.deepEqual(inspectSourceText(source, 'sample.mjs'), []);
  assert.deepEqual(inspectSourceText('.label { content: "/* text */"; background: url("https://example.test/a"); }', 'sample.css'), []);
});
test('source validation locates real JavaScript/CSS comments and syntax errors', () => {
  assert.deepEqual(inspectSourceText('const value = 1;\n// old instruction\n/* obsolete explanation */', 'sample.js').map(({code, line}) => ({
    code,
    line
  })), [
    {
      code: 'SOURCE_COMMENT',
      line: 2
    },
    {
      code: 'SOURCE_COMMENT',
      line: 3
    }
  ]);
  assert.equal(inspectSourceText('/* old selector explanation */\na { color: red; }', 'sample.css')[0].code, 'SOURCE_COMMENT');
  assert.equal(inspectSourceText('export const = ;', 'sample.js')[0].code, 'SOURCE_SYNTAX');
  assert.equal(inspectSourceText('a { color:', 'sample.css')[0].code, 'SOURCE_SYNTAX');
  assert.deepEqual(inspectSourceText('module.exports = {};', 'sample.cjs'), []);
});
test('repository scanning includes nested source, scenes, tests and root extensions while excluding generated dependencies', async context => {
  const projectRoot = await mkdtemp(join(tmpdir(), 'ember-source-contract-'));
  assert.equal(dirname(resolve(projectRoot)), resolve(tmpdir()));
  assert.ok(basename(projectRoot).startsWith('ember-source-contract-'));
  context.after(() => rm(projectRoot, {
    recursive: true,
    force: true
  }));
  const files = {
    'src/core/example.js': 'export const value = 1;',
    'scene/style.css': '.scene { display: block; }',
    'tests/example.test.js': 'const text = "// fixture data";',
    'boss.js': '// outdated instruction',
    'qa/equipment-motion/prior-example.js': '// outdated historical instruction',
    'src/node_modules/external.js': '// dependency license',
    'src/dist/generated.js': 'invalid generated artifact',
    'qa/equipment-motion/app/generated.js': 'invalid generated artifact'
  };
  for (const [relativePath, source] of Object.entries(files)) {
    const filename = join(projectRoot, relativePath);
    await mkdir(join(filename, '..'), { recursive: true });
    await writeFile(filename, source);
  }
  const result = await verifySourceTree(projectRoot);
  assert.equal(result.checkedFiles, 5);
  assert.deepEqual(result.diagnostics.map(({filename, code}) => ({
    filename,
    code
  })), [
    {
      filename: 'boss.js',
      code: 'SOURCE_COMMENT'
    },
    {
      filename: 'qa/equipment-motion/prior-example.js',
      code: 'SOURCE_COMMENT'
    }
  ]);
});
