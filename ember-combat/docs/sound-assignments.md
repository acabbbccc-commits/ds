# SEの割り当て

## 2026-11-12 着地音源の削除

sound以下の参照用・作業用を含む着地音声19ファイルと着地素材動画1ファイルを削除。同一SHA-256の別名音源も検査済み。削除一覧はqa/deleted-landing-audio.json。patch5.jsに残った旧land発行をgroundContactへ統一し、描画側の旧land分岐も削除。音声側には旧landとgroundContactの無音遮断を維持し、サンプルも合成音も再生しない。接地の視覚演出と回避開始のroll音は維持。

## 2026-11-12 敵攻撃音の監査修正

- 盾バッシュは各段のmotionで識別し、振りはparrySwing、命中は打撃音kickHit。盾打ち→突きの後半は武器音を維持。
- 持ち替えとパリィ待機は攻撃の振りイベントを発行しない。
- 黒騎士の振り上げとcharged指定の突進は強攻撃の振り音。
- 魔法属性の通常命中はelement:other。魔女の専用発射・振り音と致命音は維持。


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

## 2026-11-11 フォルダ名の統一
旧 sound にゲームからの参照がないことを確認して削除し、sound_new を sound に変更。ゲームの全49音の参照、テスト、検証スクリプトを新しいパスへ更新。上記 sound_new の記述は変更前の履歴。

## 2026-11-11 魔女の攻撃SE 10種（参照素材に差し替え）

魔女専用の合成音10種類は全て削除し、ユーザー指定の `sound/reference/RPG_Fantacy_100_Assets` のMagic／Magical分類から異なる10音を選択。原音を無加工で `sound/in_game/witch/` へコピーして割り当て。合成用スクリプトと旧一括試聴音源も削除。

| 攻撃 | ゲーム音源 | 元素材（指定素材フォルダからの相対パス） |
| --- | --- | --- |
| 星屑の五連奏 | astral.wav | Magical Energy & Spell Charging/3 (1).wav |
| 紅蓮の九花 | lotus.wav | Elemental Magic Effects/2 (1).wav |
| 氷晶の機関砲 | frost.wav | Elemental Magic Effects/2 (2).wav |
| 雷獄の星座 | thunder.wav | Elemental Magic Effects/2 (3).wav |
| 黒月の三重輪 | eclipse.wav | Dark Magic, Curses & Summoning/1 (1).wav |
| 翠嵐の二重螺旋 | spiral.wav | Elemental Magic Effects/2 (4).wav |
| 六門の虹光 | prism.wav | Magical Energy & Spell Charging/3 (2).wav |
| 月華の魔鎌 | scythe.wav | Dark Magic, Curses & Summoning/1 (2).wav |
| 金環の魔槍 | lance.wav | Enchantment, Runes & Magical Objects/1 (1).wav |
| 重星の魔槌 | hammer.wav | Dark Magic, Curses & Summoning/1 (3).wav |

発射・落雷・近接攻撃の既存再生タイミングを維持。近接の通常剣SEとの二重再生抑止、同時落雷の集約、螺旋の5発ごとの再生も維持。

プレイヤー魔女にもpatch4.jsから同じ10音を割り当て。女神変身後の追加魔法・同時近接、魔法武器による致命の振り始めも共通のbossAttackイベントで再生。既存の致命命中音は維持。キャンセル後は以後の発射音を停止し、すでに生成された雷予告のみ落下時に再生する。

割り当てと元ファイルのSHA-256は `sound/in_game/witch/sources.json`、再配置と同一性の検証は `python scripts/assign-witch-reference-audio.py`。試聴ページ：`sound/reference/witch/preview.html`。

## 2026-11-11 使用音と参照素材の分離（現在の配置）

ゲーム割り当て済み59音（共通・武器49音＋魔女10音）を `sound/in_game/` に移動。
武器・イベントの分類は維持し、旧 `_review/` の使用中3音は `in_game/crossbow/hit.wav`、`in_game/greatbow/hit.wav`、`in_game/parrySwing/parrySwing.wav` に整理。
`src/audio/samples.js` の全URLを更新。音源の内容・イベント割り当て・無音設定は維持。
未使用音、比較・参照素材、作業データは `sound/reference/` に保存し、Gitのignore対象とした。
上記の旧パスは履歴。魔女試聴ページの現在位置は `sound/reference/witch/preview.html`。

全着地の発生元（敵味方の縦振り・ジャンプ・回避・落下）を音声を持たないgroundContact演出イベントに変更。旧landも無音のまま遮断。

敵もプレイヤーと同一の武器IDと音源対応を使用。騎士の横振り・刺突を通常音、縦振り・強攻撃・突進を強攻撃音に分類。松明亡者などの敵の属性命中追加音は演出専用とし、武器ヒット音への重なりを解除。

炎属性の追加SEは全て割り当て解除。プレイヤーの炎エンチャント命中も無音とし、通常の武器ヒット音と炎の視覚演出のみ維持。確認HTMLの炎音サンプル再生も削除。
