import {
  readFile,
  readdir
} from 'node:fs/promises';
import {
  extname,
  join,
  relative,
  resolve
} from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';
import postcss from 'postcss';
const JAVASCRIPT_EXTENSIONS = new Set(['.js', '.mjs', '.cjs']);
const IGNORED_DIRECTORIES = new Set(['.git', 'node_modules', 'dist', 'assets', 'backups', 'release', '.sites-runtime']);
const GENERATED_DIRECTORIES = new Set([
  'sound/reference',
  'qa/screenshots',
  'qa/player-weapon-inputs/app',
  'qa/equipment-motion/app',
  'qa/equipment-motion/baseline-source'
]);

export function inspectSourceText(source, filename) {
  const diagnostics = [];
  const extension = extname(filename);
  try {
    if (JAVASCRIPT_EXTENSIONS.has(extension)) {
      parse(source, {
        ecmaVersion: 'latest',
        sourceType: extension === '.cjs' ? 'script' : 'module',
        locations: true,
        allowHashBang: true,
        onComment(_block, _text, start, _end, location) {
          if (start === 0 && source.startsWith('#!')) {
            return;
          }
          diagnostics.push({
            code: 'SOURCE_COMMENT',
            line: location.line,
            message: '説明は名前と処理の構造で表してください。'
          });
        }
      });
    } else if (extension === '.css') {
      postcss.parse(source, { from: filename }).walkComments(comment => {
        diagnostics.push({
          code: 'SOURCE_COMMENT',
          line: comment.source.start.line,
          message: '説明はセレクター名と構造で表してください。'
        });
      });
    }
  } catch (error) {
    diagnostics.push({
      code: 'SOURCE_SYNTAX',
      line: error.loc?.line ?? error.line ?? 1,
      message: error.message
    });
  }
  return diagnostics;
}
async function collectSourceFiles(directory, projectRoot) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') {
      return [];
    }
    throw error;
  }
  const files = [];
  for (const entry of entries.sort((first, second) => first.name.localeCompare(second.name))) {
    const filename = join(directory, entry.name);
    const relativePath = relative(projectRoot, filename).replaceAll('\\', '/');
    if (entry.isDirectory() && !IGNORED_DIRECTORIES.has(entry.name) && !GENERATED_DIRECTORIES.has(relativePath)) {
      files.push(...await collectSourceFiles(filename, projectRoot));
    } else if (entry.isFile() && (JAVASCRIPT_EXTENSIONS.has(extname(entry.name)) || extname(entry.name) === '.css')) {
      files.push(filename);
    }
  }
  return files;
}
export async function verifySourceTree(projectRoot) {
  const files = await collectSourceFiles(projectRoot, projectRoot);
  const diagnostics = [];
  for (const filename of files) {
    const source = await readFile(filename, 'utf8');
    const relativePath = relative(projectRoot, filename).replaceAll('\\', '/');
    for (const diagnostic of inspectSourceText(source, relativePath)) {
      diagnostics.push({
        filename: relativePath,
        ...diagnostic
      });
    }
  }
  return {
    checkedFiles: files.length,
    diagnostics
  };
}
if (resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  const result = await verifySourceTree(fileURLToPath(new URL('../', import.meta.url)));
  for (const diagnostic of result.diagnostics) {
    console.error(`${ diagnostic.filename }:${ diagnostic.line } [${ diagnostic.code }] ${ diagnostic.message }`);
  }
  if (result.diagnostics.length) {
    process.exitCode = 1;
  } else {
    console.log(`Source validation: ${ result.checkedFiles } JavaScript/CSS files, no comments or syntax errors`);
  }
}
