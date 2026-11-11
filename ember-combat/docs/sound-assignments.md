# SEの割り当て

添付パス一覧の75ファイルを `sound/` 以下へ元の分類フォルダを保ってコピー。
ゲームで使うURLは `src/audio/samples.js`、イベントとの対応は `src/audio/sound.js` に定義。

## 致命・パリィ

既存の `sound/critical_v4_snappy.wav` と `sound/parry_1st_v5_snappy.wav` を継続使用。
致命音は従来どおり0.18秒から再生。新規コピーの `sound/critical/` と `sound/parry/` は未割り当て。

## 武器

| 武器 | 音声フォルダ |
| --- | --- |
| ロングソード・バルデルの貫通直剣・シルバーナイトの直剣 | straight_sword |
| バトルアクス | axe |
| シミター | curved_sword |
| メイス・ヘビーナイトのメイス | hammer |
| ダガー | dagger |
| レイピア | thrusting_sword |
| スピア・シルバーナイトの槍 | spear |
| 黒騎士の剣・ヘビーナイトの大剣 | greatsword |
| ツヴァイヘンダー | colossal_sword |
| ボルト射撃 | crossbow |
| 大矢射撃 | greatbow |

各分類の `swing_light.wav` / `swing_heavy.wav` / `hit.wav` を振り・命中に割り当て。
命中音は被弾側ではなく攻撃側の武器で選択。弾の命中は射手の持ち替え後も弾種で選択。

## 共通音

`block`、`guardbreak`、`parrySwing`、`roll`、`cloth`、`drink`、`heal`、`lock`、`death`、`defeat`、`victory`、`kickHit`、`bleed` は同名フォルダのWAV。
着地音は全種類無音。属性は `fire.wav` / `other.wav`。
低HP時の心音は `heartbeat.wav`、移動中の足音は `footstep.wav`。
怯み追加音は対応するWAVがないため既存の軽い合成金属音を継続使用。

計54ファイル（新規52＋既存2）をビルド内に埋め込み、file://でも再生可能。

## 無音にしたSE

死亡音（death）、衣擦れ・装備音（cloth）、足音（footstep）、全着地音（land）は割り当て解除。合成音へのフォールバックも行わず無音。ファイルは保存。現在ビルドに埋め込むのは49音。

## sound_newへの切替
割り当て済み51音の参照先をsound_newへ変更。crossbow命中・greatbow命中・parrySwingはsound_new/_reviewの近似候補を使用。既存の無音設定（death/cloth/footstep）は継続。critical/parryもsound_new内の既存ファイルを参照。

## ドライな武器SE
武器SEと盾まわり37音をタイト化し、通常命中のstagger追加metalレイヤーを削除。致命音のみ元の長い残響を維持。

## 斧・メイス音の復元

斧・メイスは統一直前のバックアップ（sound_new/_work/axe_mace_unified/before）から6音を復元。axe/hammerそれぞれのswing_light・swing_heavy・hitを使用し、R1単発への強制置換と命中音の重複抑止を解除。

全着地音（land）は引き続き割り当て解除し、合成音も再生しない。ローリング開始音は維持。
