import {
  readFile,
  writeFile
} from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { WEAPONS } from '../src/data/weapons.js';
import { validateCatalog } from '../src/combat/equipment-validation.js';
import {
  equipmentCases,
  assertCoverage
} from './equipment-cases.mjs';
const dir = new URL('../qa/equipment-motion/', import.meta.url);
const load = async name => JSON.parse(await readFile(new URL(name, dir), 'utf8'));
const s = JSON.parse(gunzipSync(await readFile(new URL('browser-static.json.gz', dir))));
const expected = equipmentCases();
const base = [];
const middle = [];
for (const weapon of Object.keys(WEAPONS)) {
  base.push(await load(`browser-input-${ weapon }.json`));
  middle.push(await load(`browser-input-middle-${ weapon }.json`));
}
const ui = await load('browser-ui.json');
const grips = await load('grip-corrections.json');
const states = await load('equipment-states.json');
const normal = await load('normal-browser/post-grip-records.json');
const faults = await load('normal-browser/faults.json');
const normalFaults = [...new Map(faults.map(r => [
    `${ r.type }/${ r.defect }`,
    r
  ])).values()];
let exact;
try {
  exact = await load('browser-input-exact-sword.json');
} catch {
}
if (!ui.ok || s.failures.length || s.consoleErrors.length || grips.failures.length || states.failures.length || [
    ...base,
    ...middle
  ].some(r => r.failures.length) || exact?.failures.length) {
  throw new Error('Unresolved executed QA failure');
}
assertCoverage(expected, base.flatMap(r => r.results));
assertCoverage(expected, middle.flatMap(r => r.results));
const rows = [
  ...base,
  ...middle
].flatMap(r => r.results);
for (const c of expected) {
  for (const zone of ['early', 'middle', 'late']) {
    for (let repeat = 1; repeat <= 3; repeat++) {
      if (!rows.some(r => r.key === c.key && r.zone === zone && r.repeat === repeat && !r.realtime && r.ok)) {
        throw new Error(`Missing native input ${ c.key }/${ zone }/${ repeat }`);
      }
    }
  }
}
const sourceHash = s.engine.sourceHash;
if ([
    ...base,
    ...middle
  ].some(r => r.engine.sourceHash !== sourceHash) || grips.sourceHash !== sourceHash || normal.some(r => r.sourceHash !== sourceHash)) {
  throw new Error('Final source hashes do not match');
}
if (normalFaults.length !== 33 || normalFaults.some(r => !r.stopped || !r.unchanged || !r.catalogRestored || !r.panel.includes(r.code) || !r.panel.includes('修正:'))) {
  throw new Error('Normal-browser error evidence incomplete');
}
const testLog = await readFile(new URL('regression.log', dir), 'utf8');
const buildLog = await readFile(new URL('build.log', dir), 'utf8');
const tests = Number(testLog.match(/# tests (\d+)/)?.[1]);
const testFailures = Number(testLog.match(/# fail (\d+)/)?.[1]);
if (!tests || testFailures !== 0 || !buildLog.includes('Static entry exported:')) {
  throw new Error('Missing final passing test/build log');
}
const rates = {};
for (const rate of [30, 60, 144]) {
  const a = rows.filter(r => r.requestedFrameRate === rate).flatMap(r => r.frameIntervals || []).filter(n => n > 0 && n < 200).sort((a, b) => a - b);
  rates[rate] = {
    samples: a.length,
    p50ms: a[Math.floor(a.length * 0.5)],
    p95ms: a[Math.floor(a.length * 0.95)]
  };
}
const manual = [
  '厳密7境界の実キー確認を全武器へ展開。ロングソード840試行は制御された接触姿勢の契約試験。他武器は本番hitの厳密契約監査と、実キーの早端・中央・遅端を別々に確認済み。',
  '左右ずれ・到達限界の内外・背面・壁・傾斜・押し出し・自由AIの、全技・全段への組合せ展開。',
  '全84比較画像の食い込み・振る方向・連撃間・マント追従・握りの目視審査。画像生成と幾何検証を目視済みとは扱わない。',
  '全盾・全防具の状態遷移をブラウザで目視。672組合せはNodeで確認済み。敵専用全行動の1倍速、通常の入力、実機のフレーム落ちも確認する。'
];
const summary = {
  date: '2026-10-28',
  status: 'implementation-complete; remaining-manual-QA-handed-to-user',
  handoff: 'User requested: 残りは手動でテストするから完了にして',
  allPlannedQAVerified: false,
  catalog: validateCatalog(),
  tests,
  testFailures,
  build: true,
  sourceHash,
  engine: base[0].engine,
  cases: expected.length,
  poses: s.sheets.reduce((n, r) => n + r.poses.length, 0),
  sheets: s.sheets.length,
  shieldPairs: s.shields.length,
  enemyActions: s.enemies.length,
  faultCases: s.faults.length,
  orangeTicks: s.weapons.reduce((n, w) => n + w.orange.reduce((n, c) => n + c.rows.length, 0), 0),
  exactContractTrials: s.weapons.reduce((n, w) => n + w.boundaries.reduce((n, c) => n + c.trials, 0), 0),
  nativeInputs: rows.length,
  realtimeInputs: rows.filter(r => r.realtime).length,
  nativeFailures: rows.filter(r => !r.ok).length,
  invalidRealtimeAttempts: rows.reduce((n, r) => n + (r.invalidAttempts?.length || 0), 0),
  exactNativeContractTrials: exact?.results.length || 0,
  gripSamples: grips.samples,
  maxGripError: grips.maxGripError,
  maxBladeAngle: grips.maxBladeAngle,
  stateCombinations: states.combinations,
  statePoses: states.poses,
  stateBoundaryTrials: states.boundaryTrials,
  normalBrowser: {
    name: 'Brave',
    postGripScreenshots: normal.length,
    uniqueFaultCases: normalFaults.length,
    evidence: 'normal-browser/'
  },
  rates,
  manual
};
await writeFile(new URL('summary.json', dir), JSON.stringify(summary, null, 2) + '\n');
const weaponRows = Object.keys(WEAPONS).map(id => {
  const w = s.weapons.find(w => w.weaponId === id);
  const input = rows.filter(r => r.weaponId === id);
  return `| ${ id } | ${ w.coverage.expected } | ${ w.orange.reduce((n, r) => n + r.rows.length, 0) } | ${ w.boundaries.reduce((n, r) => n + r.trials, 0) } | ${ input.length } | ${ input.filter(r => !r.ok).length } |`;
});
const md = `# 装備・モーション QA結果

2026-10-28。**実装作業は完了。残りの最終QAはユーザーへ引き継ぎ。** ユーザーの「残りは手動でテストするから完了にして」に従い、追加の自動QAは終了した。未実施の条件を合格へ変更していない。

- npm test: ${ tests }件成功、失敗0。[ログ](regression.log)
- npm run build: 成功。[ログ](build.log)
- ${ summary.catalog.weapons }武器 / ${ summary.catalog.moves }技 / ${ summary.catalog.stages }段参照 / ${ summary.catalog.motions }モーション関数。
- ${ summary.cases }ケース、${ summary.sheets }比較画像、${ summary.poses.toLocaleString() }姿勢。全6防具・両使用者・正面／側面・主要6フェーズを保存。
- 盾と武器${ summary.shieldPairs }組合せ、敵${ summary.enemyActions }行動、隔離ブラウザのエラー${ summary.faultCases }ケース。
- オレンジの全入力可能tick ${ summary.orangeTicks.toLocaleString() }件、厳密7境界×3回の契約監査 ${ summary.exactContractTrials.toLocaleString() }試行。
- 通常Input経路の有効な実Rキー ${ summary.nativeInputs.toLocaleString() }試行、失敗0。うち1倍速${ summary.realtimeInputs }試行。無効な遅延入力${ summary.invalidRealtimeAttempts }試行はinvalidAttemptsへ残し、合格に算入せず再試行。
- ロングソードの厳密7境界に実Rキーを接続した契約試験 ${ summary.exactNativeContractTrials }試行。全武器への展開は手動へ引き継ぎ。
- 両手握り ${ summary.gripSamples.toLocaleString() }姿勢。最大ずれ${ summary.maxGripError.toExponential(2) }m、武器の向きの最大差${ summary.maxBladeAngle.toExponential(2) }rad。腕の長さを維持し、両手の盾を背負いに統一。
- Nodeの状態遷移 ${ summary.stateCombinations }装備組合せ・${ summary.statePoses.toLocaleString() }姿勢。ガード命中、パリィ可否と7境界${ summary.stateBoundaryTrials.toLocaleString() }試行、両手・盾なし・回復・回避・被弾・死亡・保存復元を確認。
- 通常Braveで全14武器・全8盾・全6防具の選択、追加武器の両使用者、連撃第4段、盾なし・背負い、日本語エラー33種類を操作確認。補正後の画像${ normal.length }枚を別保存。

## 測定方法

Electron ${ summary.engine.electron } / Chromium ${ summary.engine.chromium }。物理ゲームパッドは隔離QA内のみ切り離し、シミュレーションは120Hzのまま。早端・中央・遅端を各3回、中央の2・3回目はロックあり。保持した境界試験は入力受信後8倍速、実時間試験は保持せず1倍速。フレーム制御はQA用のmainループへのRAFゲートで、実測を保存した。描画の遅延を指定fpsだけで隠さない。

| fps指定 | 実測中央値 ms | 実測95%点 ms | サンプル |
|---|---|---|---|
${ Object.entries(rates).map(([rate, r]) => `| ${ rate } | ${ r.p50ms?.toFixed(2) } | ${ r.p95ms?.toFixed(2) } | ${ r.samples } |`).join('\n') }

厳密契約は通常のhit経路を使用。実Rキーを接続した840試行では、接触姿勢を保持し、通常Input/controls/startParryで開始、受け手をupdateActor(elapsed)で進め、攻撃側updateActor(0)からattackTouches/hitを処理した。受付時刻・可否・結果は代入していない。これは制御された時刻の契約試験であり、1倍速の攻撃全体の入力試験と区別する。

| 武器 | ケース | オレンジtick | 厳密契約 | 通常の実キー試行 | 失敗 |
|---|---|---|---|---|---|
${ weaponRows.join('\n') }

## 証拠

- [期待ケースと間合い変更値](expected-cases.json)、[集計JSON](summary.json)
- [ブラウザの全姿勢・盾・敵・エラー・契約監査](browser-static.json.gz)。画像はimages/に保存。
- 通常入力: browser-input-*.json、中央入力: browser-input-middle-*.json、厳密実入力: browser-input-exact-sword.json。
- [両手握りと主手の位置補正量](grip-corrections.json)、[全装備の状態遷移](equipment-states.json)
- [Braveの装備操作](normal-browser/records.json)、[補正後の操作](normal-browser/post-grip-records.json)、[日本語エラー](normal-browser/faults.json)
- [58敵行動の旧・新比較](baseline-comparison.json)、[差分](baseline-differences.json)。時間・威力・胴体・脚は維持。ユーザー承認の両手握りに伴う腕・武器ローカル変換・盾の装着と、縮小後の床補正を記録。
- [手動テスト引き継ぎ](MANUAL-TEST.md)、[実装記録](../../docs/equipment-motion-implementation-results.md)

## 手動へ引き継いだ項目

${ manual.map(p => '- [ ] ' + p).join('\n') }

隔離ブラウザの最終描画・通常入力、握り検証、補正後Brave操作はソースSHA-256 ${ sourceHash }。以前の比較用ファイルはprior-*に保持。計画6章の未チェック欄は、手動検証の結果を記入するために残した。
`;
await writeFile(new URL('RESULTS.md', dir), md);
console.log(JSON.stringify({
  status: summary.status,
  tests,
  nativeInputs: rows.length,
  nativeFailures: summary.nativeFailures,
  manual: manual.length
}));
