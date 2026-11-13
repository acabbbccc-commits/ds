# 敵攻撃SE監査（2026-11-11）

## 2026-11-12 修正

最終検証: `npm test` 全533件通過。`npm run build` 成功。旧landを期待していたground-motionテストは、現在のgroundContactを1回・旧landを0回期待する内容へ更新。

下記5項目を修正済み。盾振りはparrySwing、盾命中はkickHit、魔法の通常命中はelement:otherを使用。持ち替え・パリィ待機の振りイベントを停止。黒騎士はunderhandおよびcharged指定を強音に分類。関連86テスト通過、配布用静的ビルド更新済み。JSONは修正後の結果に更新（非攻撃4行動の振りが消え、89回）。以下の発見事項と「本体変更なし」の記述は修正前の監査記録。

## 範囲と方法

現行ソースを対象に敵15種・70行動を120fpsで進め、93回の振りイベントから実際に選ばれるサンプルを記録した。連続技は各段を検査。命中は各接触窓のデータを使ってhit処理を直接呼び、選択サンプルを検査した（実際の空間接触の再現とは別）。構え・持ち替えには命中検査を行わない。魔女はboss.js、共有magic-emitter、音声ルーティングのコードと既存テストを確認した。

再実行: `node scripts/audit-enemy-audio.mjs`。全件結果: `enemy-audio-audit.json`。

## 発見事項

| 優先度 | 問題 | 範囲・原因 |
| --- | --- | --- |
| 高 | 盾バッシュが剣・槍・メイスの音になる | バルデル直剣/クロスボウ、ヘビーナイト2種、銀騎士直剣/槍/大弓、黒騎士のbashと、銀騎士直剣/大弓のbashThrust初段。計10行動。振りは装備武器swing_light、命中も装備武器hit。盾モーションを音へ伝える情報がない。bashThrust後半の突きは武器音で正しい。 |
| 中 | 持ち替え時に攻撃の振り音 | balderCrossbow/silverGreatbow/hollowCrossbow のswitchMelee。攻撃しない行動もannounceSwingを通過する。 |
| 中 | パリィ待機に刺突剣の振り音 | balderRapier.parryStance。待機開始時にthrusting_sword:swing_lightが鳴る。パリィ成功音とは別。 |
| 中 | 黒騎士の強い攻撃が通常音 | golfとrunningがgreatsword:swing_light。判定がoverheadまたは技ID内のheavy/slam/charge/poundに依存。runningはcharged:trueでも技IDにchargeがないため通常扱い。golfもunderhandのため通常扱い。強音への変更は演出上の判断を伴う。 |
| 中 | 魔女の魔法命中が直剣音 | bossはhollow由来で武器sword。遠隔魔法magicContactも近接魔法もhitに魔法音の分類を渡さず、world.hitはattacker.weaponを渡す。Soundの魔女専用処理はbossAttackとswingのみなので、通常命中はstraight_sword:hit。10種の発射・振り音の個別割り当ては存在するが命中は共通の直剣音になる。 |

## 確認できた正常な点

- 敵の武器IDはactor生成時のENEMY_LOADOUTSで補正される。定義の旧weapon値だけで判断すると誤判定するが、実行時のレイピア・黒騎士剣・ヘビーナイト大剣等の通常武器音は正しい。
- 弓・クロスボウはprojectile指定が武器IDより優先され、飛翔後の持ち替えでも弾種に対応した命中音になる。
- 連続攻撃は各接触窓で振りイベントが出る。今回の記録では各回にサンプルが割り当てられる。
- 魔女10種には別々のWAVが定義される。近接は通常剣の振り音と専用音を同時再生しない。雷は同時3地点のうち1地点のみ、螺旋は5発ごとに音声イベントを発行する設計。
- 死亡・衣擦れ・着地は明示的な無音設定。敵の属性追加演出はvisualOnlyで追加音を抑制する。
- 関連テスト84件通過（combat-audio / witch-magic / knights / black-knight）。WAVの存在とRIFF/WAVE形式検査も通過。

## 制限

今回は割り当て・イベント発火の監査。全WAVの聴感評価、実スピーカーでの聞き比べ、全場面の音量・クリッピング評価は未実施。Electronの魔女実行検査も起動コマンドが出力なしで終了コード1となり、新たな実機再生確認は成立していない。既存のqa/witch-audio-runtime.jsonを今回の実行結果とは扱っていない。

ゲーム本体と音源の変更は行っていない。確認用スクリプトと監査結果のみ追加。
