# 会話カットシーン

戦闘コードから隔離した会話専用モードです。新しい描画・キャラクタ・入力制御・JSON・検証コードをすべて `scene/` に置いています。依存は既存プロジェクトのthree.jsとViteです。`src/combat/` や `src/render/` は読み込みません。既存の `src/main.js` は起動・入力フレームの受け渡し・終了時の戻り先のみ接続します。

## 起動と操作

既存のゲームを起動し、スタート画面の「カットシーンを選ぶ」から選択します。

| ID | タイトル |
|---|---|
| `soldier-crossroads` | 城門での出会い |
| `soldier-after-battle` | 戦いのあとで |

どちらもプレイヤー → 亡者兵士 → プレイヤー → 亡者兵士の2往復です。独立した第三者視点で両者を表示し、現在の話者の頭上に吹き出しを出します。

- Enter / Space、ゲームパッドの決定（標準A / PlayStation ×）、画面の「次の台詞へ」で1台詞進みます。
- 最終台詞も決定するまで表示し、「会話を終える」で終了します。
- Esc、ゲームパッドB / ○、画面右上で途中終了できます。
- キーボードのTab・矢印は会話内のボタンを切り替えます。
- 再生中はゲーム側の更新ループを止めるため、移動・攻撃・AI・ダメージ処理はありません。
- スタート画面からの再生は終了後スタート画面へ、戦闘後の再生は終了後リザルトへ戻ります。

## 台詞・配役・構図を編集する

`data/*.json` が編集元です。1ファイルが1カットシーンです。

```json
{
  "id": "my-scene",
  "title": "新しい会話",
  "description": "スタート画面の説明文",
  "environment": "courtyard",
  "camera": {"position": [0.6, 3.1, 7.8], "target": [0, 1.05, 0], "fov": 42},
  "characters": {
    "player": {"name": "プレイヤー", "model": "player", "position": [-1.35, 0, 0], "lookAt": "soldier"},
    "soldier": {"name": "亡者兵士", "model": "hollowSoldier", "position": [1.35, 0, 0], "lookAt": "player"}
  },
  "dialogue": [
    {"speaker": "player", "text": "ここに台詞を書く。"},
    {"speaker": "soldier", "text": "返事を書く。"}
  ]
}
```

`speaker` は `characters` のキーを指定します。台詞の個数や順番は自由に変更できます。`characters` に追加して3人以上で話すことも可能です。モデルは現在 `player` / `hollowSoldier` の2種類で、会話用の独立した簡易モデルです。新モデルの制作は `characters.js`、場面の追加は `stage.js` を拡張します。

ファイルをコピーし、重複しない `id` と台詞を設定すると、次回起動・ビルド時にカタログとスタート画面の選択肢へ自動登録されます。開発中は `npm run dev`、配布用は `npm run build` 後に再読み込みしてください。JSONはバンドルに同梱するので、既存の `index.html` / `dist/index.html` の `file://` 起動でも動きます。配布済みバンドルの台詞変更には再ビルドが必要です。

## 戦闘終了後にIDで再生する

`after-battle.json` で結果ごとのIDを指定します。初期設定は勝利時に `soldier-after-battle`、敗北時は `null`（会話なし）です。途中のウェーブでは再生せず、戦闘全体の勝敗が決まった後に1回だけ再生します。会話完了・途中終了のどちらでも通常のリザルトへ進み、従来のHP・アイテム補充処理を行います。

```json
{"victory": "soldier-after-battle", "defeat": null}
```

別の呼び出し元からの接続用APIも本番ビルドで使えます。

```js
// スタート画面等からIDで直接再生。終了後はスタートへ。
window.emberCutscenes.play('soldier-crossroads');

// 次回の戦闘終了時に再生するシーンを選択（現在の起動中のみ有効）。
window.emberCutscenes.setAfterBattle('victory', 'soldier-crossroads');
window.emberCutscenes.setAfterBattle('defeat', null);

// 登録一覧・現在の再生状態・戦闘後設定を参照。
window.emberCutscenes.list;
window.emberCutscenes.state; // {id, index, speaker, total, source} または null
window.emberCutscenes.afterBattle;
```

未登録ID・二重再生・台詞の不正な話者などはエラーにします。戦闘後IDの変更が不正なら、以前の設定を維持します。

## 検証

`ember-combat/` から実行します。

```powershell
node --test scene/tests/*.test.js
npm test
npm run build
node node_modules/electron/cli.js scene/qa/check.cjs
```

最後のコマンドは既存ウィンドウに接続せず、非表示の隔離Electronでタイトルの2選択肢、実キーの1台詞送り・長押し抑止、ゲームパッド、戦闘停止、勝敗後の遷移、ID変更、静的起動、狭い画面の描画を検証します。スクリーンショット・結果・検証用ビルドはGit対象外の `scene/qa/artifacts/` に保存します。
