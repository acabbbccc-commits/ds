import {
  writeFile,
  readFile
} from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import {
  KNIGHT_ENEMIES,
  KNIGHT_ATTACKS,
  KNIGHT_SOURCES
} from '../src/data/knights.js';
const root = resolve(import.meta.dirname, '../..');
const powerLabel = {
  estimate: '今回の調整値',
  'user-guide': '依頼文のガイド系近似値・原本未照合',
  mixed: '提示値と調整値の混在'
};
const sources = Object.values(KNIGHT_SOURCES).map(s => ({
  ...s,
  checked: '2026-10-28',
  kind: 'community'
}));
sources.push({
  title: 'パリィ可能な敵・ヘビーナイトのリポスト制約',
  url: 'https://darksouls.wikidot.com/parry',
  checked: '2026-10-28',
  kind: 'community'
});
const images = [];
for (const name of new Set(Object.values(KNIGHT_ENEMIES).map(e => e.image))) {
  const content = await readFile(resolve(root, 'ember-combat/src/assets/knight-references', name));
  images.push({
    name,
    url: `https://darksouls.wikidot.com/local--files/enemies/${ name }`,
    local: `ember-combat/src/assets/knight-references/${ name }`,
    bytes: content.length,
    sha256: createHash('sha256').update(content).digest('hex'),
    rights: 'Game imagery © FromSoftware / Bandai Namco; hosted by Dark Souls Wiki',
    checked: '2026-10-28'
  });
}
const manifest = {
  checked: '2026-10-28',
  sources,
  images,
  method: 'Enemy images and community descriptions were compared with the authored meshes and procedural joint motions. No original game models/animations were extracted. Motion seconds, reach, defense, poise, AI, and unspecified attack powers are authored estimates. Future Press original tables were not directly verified.',
  distinctions: [
    'Heavy greatsword uses the documented Painted World HP 686; the unspecified 775 estimate is not used.',
    'Balder crossbow melee switching is an authored extension allowed by the request; the source only confirms a sniper.',
    'Silver greatbow switches to sword/shield at close range.',
    'Heavy knights can be parried but cannot be riposted.',
    'Attack power is before defense, not guaranteed HP damage.'
  ],
  loadouts: Object.fromEntries(Object.entries(KNIGHT_ENEMIES).map(([id, s]) => [
    id,
    {
      ...s,
      attacks: Object.fromEntries(Object.entries(KNIGHT_ATTACKS[id]).map(([key, d]) => [
        key,
        {
          label: d.label,
          ar: d.ar,
          powers: d.powers,
          powerSource: d.powerSource,
          windup: d.windup,
          active: d.active,
          recovery: d.recovery,
          duration: d.duration,
          contacts: d.parryStance || d.switchToMelee ? 0 : d.sequence?.length || 1,
          range: d.range,
          staminaDamage: d.staminaDamage,
          unparryable: d.unparryable,
          unguardable: d.unguardable,
          motion: d.motion,
          note: d.note
        }
      ]))
    }
  ]))
};
await writeFile(resolve(root, 'reference/knights.sources.json'), JSON.stringify(manifest, null, 2) + '\n');
const lines = [
  '# バルデル・ヘビーナイト・シルバーナイト — 装備別モデルと攻撃',
  '',
  '確認日: 2026-10-28。8装備、51攻撃・持ち替えパターン（遠距離版から継承する近接攻撃を含む）。',
  '',
  '## 起動・確認',
  '',
  '`ember-combat/index.html` または `ember-combat/dist/index.html` を開き、スタート画面の8個の「プレビュー」を選ぶ。各画面で以下を確認できる。',
  '',
  '- 3Dと保存した参照画像を並べて比較。正面・左右・背面・自動回転、距離調整。',
  '- 待機・歩行・ガード、各攻撃の選択、0.25× / 0.5×、シーク、一時停止、30FPSコマ送り、ループ切替。',
  '- 予備動作・攻撃判定・後隙の色分け。連撃は段ごとに独立した判定。',
  '- 「選択攻撃を反復」「自由戦闘」で120Hzの実際の戦闘処理へ切替。通常の「装備と戦闘設定」にも8体を追加。',
  '- 地域別HPと取得ソウルを切替。HP・配置リセット、Escによる一時停止、スタート画面への復帰。',
  '',
  '## 照合した資料と制作範囲',
  '',
  ...sources.map(s => `- [${ s.title }](${ s.url })`),
  '- [メイス](https://darksouls.wikidot.com/mace)・[大剣](https://darksouls.wikidot.com/greatsword)の装備形状も参照。',
  '',
  '外見はゲーム画像、攻撃の種類・動きの特徴とHPはコミュニティの記述を照合した。モデルは独自ジオメトリ、モーションは関節制御で制作。ゲームのモデル・アニメーションを抽出したものではなく、実機映像のフレーム計測や原作との完全一致を主張するものではない。',
  '',
  'Future Press原本は今回直接照合していない。依頼文にある404・378・272・360〜512・440・380等は「ユーザー提示のガイド系近似値」として採用し、由来を画面とデータに表示。それ以外の攻撃力、予備・判定・後隙、リーチ・踏み込み、スタミナ削り、防御・強靭・AIは今回の調整値。攻撃力は防御計算前の値で、実際のHPダメージは共通の防御式を通す。',
  '',
  '参照画像7枚はゲーム内の外見確認用。ヘビーナイトの画像は大剣版をメイス版の鎧・盾にも共用する旨を明記。画像URL・取得日・SHA-256と全設定は [knights.sources.json](knights.sources.json) に保存。画像の権利表記はプレビューに表示。',
  '',
  '## 装備・HP',
  '',
  '| ID | 装備 | HP（地域） | 外見の照合点 |',
  '|---|---|---|---|',
  ...Object.entries(KNIGHT_ENEMIES).map(([id, s]) => `| ${ id } | ${ s.equipment } | ${ s.regions.map(r => `${ r.hp }（${ r.label }）`).join(' / ') } | ${ s.appearance } |`),
  '',
  '大剣ヘビーナイトは資料で確認できた絵画世界の686を採用。依頼文の686〜775のうち、地域・条件を確認できない775は採用していない。',
  '',
  '## 攻撃設定',
  '',
  '各表の秒数は初段の予備 / 代表的な有効時間 / 最終段の後隙。連撃の総時間は「全体」、個々のタイミングと段間の後隙は `src/data/knights.js` のsequenceを参照。次段の予備動作は前段の判定と後隙が完了してから始まる。'
];
for (const [type, spec] of Object.entries(KNIGHT_ENEMIES)) {
  lines.push('', `### ${ spec.label }`, '', '| 動作 | 攻撃力（防御前） | 段数 | 予備 / 判定 / 後隙（秒） | 全体（秒） | 攻撃力の出典 |', '|---|---:|---:|---|---:|---|');
  for (const d of Object.values(KNIGHT_ATTACKS[type])) {
    lines.push(`| ${ d.label } | ${ d.powers?.join(' → ') || d.ar } | ${ d.parryStance || d.switchToMelee ? 0 : d.sequence?.length || 1 } | ${ d.windup.toFixed(2) } / ${ d.active.toFixed(2) } / ${ d.recovery.toFixed(2) } | ${ d.duration.toFixed(2) } | ${ powerLabel[d.powerSource] } |`);
  }
}
lines.push('', '## 特殊挙動', '', '- レイピアのパリィ構え: 正面からの近接攻撃を構えの受付中だけ弾き、リポストへ遷移。構え自体には攻撃判定なし。背後からの攻撃と飛び道具を弾かない。リポスト単独もモーション確認用に選択可能。', '- ヘビーナイト: 武器攻撃をパリィ可能。リポストは不可で、既存の自動接近パッチも対象外。パリィ後は通常攻撃で追撃できる。', '- 盾貫通突き: 剣・槍を盾の上に持ち上げてから突き、正面ガードを無視。パリィは可能。', '- 大矢: 時間をかけて飛行し、回避・横移動・遮蔽物で外せる。命中でノックバック、ガード時も後退。ボルト・大矢ともパリィ不可。', '- 大弓: 距離3.7未満で持ち替え動作を経て直剣・盾のAIへ。クロスボウの持ち替えも依頼に合わせて補完し、資料で確認できた射手の挙動との違いを表示。', '- 近接連撃は各段のhit集合を分離し、ガード後も後続段が出る。槍三段は攻撃方向をほぼ固定。', '', '## ファイルと検証', '', '- `src/data/knights.js`: 装備・地域・攻撃・資料の定義。', '- `src/render/knight-model.js` / `knight-motion.js`: 8装備の形状と関節モーション。', '- `src/combat/knight-combat.js`: 間合い別AI、反復、持ち替え、飛翔体。', '- `src/ui/knight-preview.js`: スタート画面の個別ボタン、資料比較、再生と実戦切替。', '- `tests/knights.test.js`: 地域別HP、全攻撃の段数・威力・ガード・パリィ、反撃、飛行、持ち替え、有限な関節変換、ヘビーナイトの致命制約。', '- `npm run qa:knights`: 隔離した非表示Electronで全51パターン、8体の通常戦闘選択、Qガード入力、Esc一時停止、コマ送り、背面、モバイル、file://を検証。', '- `qa/knight-ui-evidence.json` と `qa/screenshots/knights-*.png`: 確認結果・画像。', '', '生成: `node scripts/export-knight-reference.mjs`（ember-combatディレクトリから）。', '');
await writeFile(resolve(root, 'reference/SPEC_knights.md'), lines.join('\n'));
console.log(`Wrote SPEC_knights.md and knights.sources.json (${ images.length } images, ${ Object.values(KNIGHT_ATTACKS).reduce((n, m) => n + Object.keys(m).length, 0) } motions).`);
