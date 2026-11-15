# patch5 正式統合の検証

2026-11-15 / main

- patch5.js と非同期インストールを撤去。仕様値、HP、防具、武器強化、毒と命中処理を本体へ統合。
- 敵の命中イベントは攻撃側の actorType を保持。松明の火エフェクトは visualOnly とし、通常メイスの専用命中音を維持。
- 敵一覧は最初の生成時から正式 HP を使用。武器選択・強化・再表示は同一の小数 AR 計算を使用。
- npm test: 568 成功、失敗0。正式仕様用6件の回帰テストを含む。
- 正式仕様・patch6/7・魔女弾幕の最終対象テスト: 47 成功、失敗0。
- npm run check:source: 198 ファイル成功。装備検証も test/build の前処理で成功。
- npm run build: 成功。配布用 index.html と assets も更新。
- scripts/check-combat-balance.cjs: ビルドした画面で実行成功。console error なし。結果は combat-balance-runtime.json。
- 画面で確認: バルデル直剣 HP70/190、斧Lv.3の選択時・タイトル再表示時 AR14.4、ハベル＋寵愛 HP324、装備変更時 HP割合維持、魔女 HP81 と致命AR43、魔女装備変更後 HP18/36。

既存セーブは初期化せず、保存済みの育成ポイント・装備・武器レベルに新仕様を適用する。実行ファイルの再パッケージと外部リポジトリへの push は行っていない。
