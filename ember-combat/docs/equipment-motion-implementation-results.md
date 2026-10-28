# 装備・近接モーション共通化の実装記録

2026-10-28。実装作業は完了。ユーザー指示により、残りの最終QAを手動テストへ引き継いだ。実施済みと未実施の条件は [QA結果](../qa/equipment-motion/RESULTS.md)、手順は [手動テスト引き継ぎ](../qa/equipment-motion/MANUAL-TEST.md) を参照。

## 装備の棚卸しとID対応

既存の `sword` / `axe` / `curved` / `mace` / `dagger` / `spear` / `greatsword` と `kite` / `cracked` / `tower`、防具 `knight` / `havel` のIDを維持した。

| 使用していた敵・外観 | 旧データの武器ID | 独立した武器ID | 盾ID | 防具一式ID |
|---|---|---|---|---|
| 黒騎士 | greatsword | blackKnightSword | blackKnightShield | blackKnight |
| バルデル直剣 | sword | balderSideSword | balderShield | balder |
| バルデル刺突剣 | sword | rapier | buckler | balder |
| バルデル射手の近接武器 | sword | balderSideSword | balderShield（通常は盾なし） | balder |
| ヘビーナイトのメイス | mace | heavyKnightMace | heavyTower | heavyKnight |
| ヘビーナイトの大剣 | greatsword | heavyKnightGreatsword | heavyTower | heavyKnight |
| シルバー直剣 | sword | silverKnightSword | silverKnightShield | silverKnight |
| シルバー槍 | spear | silverKnightSpear | silverKnightShield | silverKnight |
| シルバー射手の近接武器 | sword | silverKnightSword | silverKnightShield（持ち替え後） | silverKnight |

亡者・兵士は既存の sword / kite、槍兵は spear / kite、斧兵は axe、松明亡者は実際のデータどおり mace を利用する。松明装備を新設していない。これらは同じ基本防具メッシュに肌・布・色の外観差を付けていたため、専用の防具装備は増やしていない。身体の外観差を基本防具の生成時に維持した。既存 tower と heavyTower は別のモデル・IDのまま。新しい盾の防御率1.0と受け能力56（heavyTowerのみ82）は、敵が従来利用していたkite / towerの性能を維持した。外見から未知の敵用防御値を推測して増減させない。

クロスボウ・大弓・矢は敵専用の描画スロットであり、プレイヤー武器カタログには登録していない。

## 技と実行API

`src/data/weapons.js` が装備と技参照、`src/data/moves.js` が不変の技定義、`src/render/motion-registry.js` が実際の描画関数を保持する。データ層から描画実装をimportしない。`combat.js` の旧exportと敵用の技名APIは互換窓口として残した。

```js
world.equip(actor, { weapon: 'blackKnightSword', armorSet: 'blackKnight' });
world.startMove(actor, 'blackKnight.combo');
```

既存7武器は light の左右、heavy、running、jump、retreat、片手・両手を明示的に列挙。槍の盾チクは `spear.one.shieldPoke.0` / `.1`。片手・盾装備が必要。連撃は一つの技のまま、各段の hit Set と発動フラグを実行ごとに作る。

新武器の本番ボタン割当は `inputMapping: null`。通常／強攻撃ボタンから勝手に先頭の技を実行しない。タイトルの「装備・技IDを試す（開発用）」で使用者、武器、盾、防具、持ち方、技IDを選び、通常の `startMove` を通して再生できる。停止、速度変更、抽象判定の表示も用意した。

騎士の敵用威力・消費0・連撃の威力差を維持。基本敵の既存の消費も維持。新武器のプレイヤー威力と消費は既存カテゴリを基準とした **仮調整値**。新防具は騎士一式の性能を仮使用し、取得方法を未確定と表示。価格nullの開発用防具を店で販売しない。プレイヤーの新技も既存のスタミナ不足・負債モデルに従う。

共通化の対象外は各 bash、silver の bashThrust / shieldPierce、rapier の parryStance / riposte、射撃・持ち替え。敵専用カタログで保持し、プレイヤーの moveIds に入れない。既存の塔盾入力のキック、両手時の強攻撃、ガード・パリィ・背負いを維持。

## 体格・間合い・軌道

通常の全身スケールを1.0にし、`large` の巨人QAのみ2.6を維持。従来値は `legacyScale` に残し、騎士AIの距離比較に使用する。バルデル1.12、ヘビー1.50、シルバー1.22に応じて比較距離を補正。黒騎士の通常接近停止距離2.35→1.90、近接選択の上限3.5→2.85、走り込みの開始帯4.2〜9→3.4〜8.2。技の range は旧値÷旧全身スケール、小数4桁。踏み込み・approach・時間・威力は維持。全技の変更値は `expected-cases.json` の rangeChanges に記録した。

旧表示と旧接触に別々に存在していた横振りの補間を統合。基本武器は表示に合わせた smooth / 1.3→-1.3、黒騎士は smooth / 1.4→-1.45、他の騎士は smooth / 1.15→-1.15。回転技は2π。これは接触する時刻に影響するため、パリィ監査を再実施した。受付定数は変更していない。

共通時間軸は attackFrame / attackRoot / attackSweep / attackAngle。敵の初期追尾とプレイヤーのロック追尾も同じ関数から実戦と予測へ適用。QAの受け手が敵の場合は、プレイヤー→敵という更新順による1tick差も予測に反映した。

旧コードをHEADから検証用フォルダへ読み取りコピーし、旧・新の通常の敵攻撃開始APIで58行動を比較した。`baseline-comparison.json` に時間・威力・強靭削り・関節姿勢を保存。時間・威力・胴体・脚・膝を維持し、縮小後の床補正と、ユーザー承認済みの両手握りに伴う腕・武器ローカル変換・盾装着を差分として記録した。途中で欠けた腰の予備動作は、登録済みモーション内の明示的な基礎姿勢レイヤーとして復元。最初の `baseline.json` は攻撃状態を直接作った資料であり、最終比較の根拠は通常APIを通した再取得結果とする。

判定は従来の範囲・方向・高さによる抽象判定。刃メッシュとの厳密な接触へ変更していない。開発画面の範囲表示は、接触処理と同じ range + 0.25、方向、角度幅を表示する。

## 不整合の扱いと所有権

初期化、装備、新規生成・復元、攻撃開始、各tickの接触前、描画前で武器→技→各段→登録関数を検証。ビルドとnpm testの前にも実行。空セット、必須技欠落、参照切れ、motionId欠落・未登録、後段のみ欠落、持ち替え後の旧技要求を構造化エラーとして扱う。装備候補は検証後に適用し、攻撃は検証前に消費や状態変更をしない。

日本語パネルに使用者、装備、技、段、フィールド、定義元、修正方法を表示し、元の例外をコンソールと equipmentDiagnostics / equipmentError に保存。戦闘停止後の再描画では同じエラーを繰り返さない。ボタン未設定と通常の持ち方・盾・スタミナ不足は設定漏れ例外から区別する。

装備ごとに所有するGroup・geometry・material・textureを交換時に破棄する。関節や回復瓶は装備Groupに含めない。旧メッシュ全体の一括非表示を廃止し、盾の装着先・両手補助握り・マントをフレームごとに復元する。

## 保存互換と実行

新武器の強化値は旧保存から読み込む際にLv1を補完。既存武器のID・強化値・防具・所持品を維持。新武器もHUD名、カテゴリを区別したアイコン、強化画面に対応。連撃の全段へ強化倍率を適用する。防具交換で寵愛の指輪の倍率が累積しない回帰テストも追加した。

```powershell
npm test
npm run build
npm run qa:equipment:static
npm run qa:equipment:inputs
```

`npm run qa:equipment` は実施した標準の隔離ブラウザ検証を再実行するコマンド。追加した状態遷移・最終手動QAまでの全条件を自動的に完了させる意味ではない。Braveで全装備の選択、代表技の再生、連撃第4段、両使用者と日本語エラー33種類を確認した。厳密7境界の実キー契約試験はロングソード840試行まで実施。他武器への展開・全画像の目視・全地形と自由AIの組合せはユーザーの手動検証へ引き継いだ。

## 通常ブラウザ確認での追加修正

防具変更後に開発用HPが上限を超えて残る表示（30000 / 594）を修正。装備変更時にHPとスタミナを上限内へ揃え、通常Braveで594 / 594を確認した。

両手時に左手が握り位置から最大約48cm離れていたため、ユーザー承認に基づき両腕を補正した。両手が届く範囲へ主手を最小限移動し、武器の向きを維持してから補助手を合わせる。腕の長さは変更しない。盾の装着は最後の共通処理へ集約し、敵の両手技でも背負いを維持。8,280姿勢で握りのずれ・方向差を検証し、腕・武器ローカル変換・盾の差分をbaseline-comparison.jsonとgrip-corrections.jsonへ保存した。
