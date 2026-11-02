# EMBER — Combat Study

ダークソウル1の初期近接戦闘を参考にしたブラウザ向け戦闘実験です。Gitの管理ルートはこの `ds/` ディレクトリです。

- [現在の正式戦闘仕様](reference/SPEC_combat.md)：ST140・段階別支払い・3秒スタンと無料パリィ／致命。
- [現在の実装状態と参考仕様](reference/SPEC.md)：0章が現在の実装、1〜6章が再現元の参考仕様。
- [黒騎士の仕様・モデル・7攻撃](reference/SPEC_black_knight.md)：スタート画面の「入力テストモード(黒騎士)」から検証。HP710・800ソウル、全技ガード・パリィ可能。[アニメーション入りGLB](reference/models/black_knight.glb)も同梱。
- [バルデル・ヘビー・シルバーナイトの8装備と全攻撃](reference/SPEC_knights.md)：個別プレビュー、参照画像との比較、スロー・コマ送り、地域別HP、反復・自由戦闘。[資料・設定一覧](reference/knights.sources.json)。
- [ゲームの起動方法・操作](ember-combat/README.md)
- `ember-combat/src/`：戦闘、入力、描画、音響、UI。
- `ember-combat/tests/`：自動回帰テスト。
- `ember-combat/qa/`：過去の実操作・資料照合記録。
- `reference/images/`、`analysis/`：参考画像と動画からの抽出画像。

## 開発・検証

```powershell
cd ember-combat
npm ci
npm run dev
# http://127.0.0.1:5173/game.html

npm test
npm run build
```

`npm run build` は `ember-combat/dist/` と静的配信用の `ember-combat/index.html`・`assets/` を生成します。`ember-combat/dist/index.html` をダブルクリックすれば、サーバーなしで遊べます。`ds/` をHTTP公開する場合は `/ember-combat/` から遊べます。

Git操作は `ds/`、`ember-combat/` のどちらからでも同じリポジトリに対して行えます。参考動画 `reference/ds1_combat.mp4`（約352MB）はローカル保管し、Git対象から除外しています。`node_modules/`、`dist/`、検証スクリーンショットなどの除外設定は `ember-combat/.gitignore` を参照してください。
