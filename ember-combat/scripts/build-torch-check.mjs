import { build } from 'vite';
import { writeFile, copyFile, readFile } from 'node:fs/promises';
const result = await build({ configFile: false, logLevel: 'error', base: './', build: { write: false, assetsInlineLimit: Infinity, lib: { entry: 'src/audio/torch-check.js', name: 'TorchCheck', formats: ['iife'] }, rollupOptions: { output: { inlineDynamicImports: true } } } });
const code = (Array.isArray(result) ? result[0] : result).output.find(x => x.type === 'chunk').code;
const recording = (await readFile('qa/torch-recording.wav')).toString('base64');
const html = `<!doctype html><html lang="ja"><meta charset="utf-8"><title>松明亡者・メイス 音の比較</title><style>body{background:#15191f;color:#eee;font:16px system-ui;max-width:900px;margin:40px auto;padding:0 20px}button{padding:12px;margin:5px;border:1px solid #769caa;border-radius:6px;background:#253844;color:white;cursor:pointer}section{border-top:1px solid #52606b;margin-top:24px}pre{white-space:pre-wrap;font-size:12px}#status{color:#8be6b1}#playing{min-height:2em}</style><h1>松明亡者と通常メイスの音比較</h1><p>音声修正版 2026-11-12 — <a href="index.html">現在のゲームを開く</a></p><section><h2>録画と疑わしい追加音</h2><p>録画から抽出した音</p><audio controls src="data:audio/wav;base64,${recording}"></audio></section><p>ゲーム本体と同じ戦闘・音声処理で実際に攻撃と命中を発生させて照合します。音源を内蔵しているので、このHTMLだけで開けます。</p><p id="status">検証中…</p><div id="controls"></div><p id="playing"></p><details><summary>戦闘イベントと再生音の記録</summary><pre id="log"></pre></details><script>${code.replaceAll('</script', '<\/script')}</script></html>`;
await writeFile('torch-audio-check.html', html);
await copyFile('torch-audio-check.html', 'dist/torch-audio-check.html');
console.log('Created torch-audio-check.html');

