# Patch 10 人型NPC対戦

オリジナルの敵NPC33体を、1対1と33連戦でプレイできます。各NPCの風貌、装備、攻撃の組み合わせと判定時間は個別に設定しています。

## 起動と確認

`ember-combat` で実行します。

```powershell
node patch10.js
```

- [対戦](http://127.0.0.1:5173/game.html)のタイトル画面にある「敵NPCの動作確認」から、確認する敵を選んで「1対1で戦う」を押します。
- [人型NPCプレビュー](http://127.0.0.1:5173/npc/preview_npc.html)で33体を切り替え、モデルと参照写真を並べて確認できます。モデルはドラッグで回転します。正面・背面ボタン、動作選択、再生停止、タイムライン操作が使えます。
- 5173番ポートを使用中の場合は、`node patch10.js --port 5174` で別ポートを使えます。

「敵NPCの動作確認」と「NPC合戦を観戦」は通常の開発起動と配布版でも使えます。動作確認ではPatch 10の人型NPC33体に加え、亡者系・黒騎士・騎士の装備違いを選べます。合戦は初期20体と増援80体の計100体で、全48種が通常の見た目と戦闘動作で登場します。

## 実装方針

| 項目 | 構成 |
| --- | --- |
| NPC | `<英語のID>/npc.js` に体格、色、衣装、武装、戦闘パラメーターを保持し、`registry.js` が33体を登録 |
| 敵ステータス | `patch10.js` が `NPC_STATUS` を公開。HP・スタミナ・強靭度・攻撃力・移動速度・装備・報酬をNPCのIDで参照 |
| 特殊技 | 各NPCの `special.js` に魔法11件、特殊射撃2件、特殊行動26件、武器技10件を定義。実戦とプレビューで同じ攻撃データを使用 |
| 3Dモデル | `model.js` で胴、頭、腕、脚の関節ツリーを作成。色・寸法・仕立てを各NPCのデータから反映 |
| 装備 | `equipment.js` が胴と頭、`tailoring.js` が衣装の個別の造形と背負い具、`weapons.js` が武器と副装備を生成 |
| モーション | `motions.js` が共通リグに動きを付け、`motion-profile.js` が武器・装備・体格による構えを決定。`motion-player.js` が実戦中の姿勢をつなぐ |
| ゲーム統合 | `runtime.js` が既存の対戦・ダメージ・ガード・パリィ・報酬処理と連携 |
| 検証 | `checks.js` が3点を判定。`check-roster.mjs` が全体を検査。`review-sheet.mjs` が33体の一覧画像をソフトウェア描画 |

後からプレイヤーへ流用する場合、`weapons.js` の `createWeapon(id, trim)` と `createOffhand(id, palette)` が Three.js のグループを返します。主武器の柄元は原点、長手方向は +Y です。胴と頭は `createArmor(rig, profile)` と `createHeadgear(head, profile)` で装着できます。共通リグは `model.js` にあり、モーション制御は `applyMotion(rig, state, seconds, attack, actor)` で独立して使えます。

実戦では移動距離から歩行周期を進め、足首から腿・膝の角度を計算します。攻撃は `combat.js` の判定時間に合わせ、横斬りの角度、突きの穂先、長柄武器の添え手、弓弦の解放を動かします。攻撃力・射程・判定時間は既存の値を使います。プレビューのタイムラインで予備動作・判定・後隙と、ガード崩れやパリィを受けた姿勢を確認できます。

## 写真・公開動画・実測データ

実物はメトロポリタン美術館のCC0写真14点を `reference-images/` に同梱しています。各NPCのプレビューから資料ページとクレジットを確認できます。 [Met Open Access](https://www.metmuseum.org/hubs/open-access) · [大鎧の画像の配布元](https://commons.wikimedia.org/wiki/File:Armor_(Yoroi)_MET_DT784.jpg)

公開動画にはフェンシングと鍛冶の映像を収録先へのリンク付きで掲載しています。CMUの公開デモと対応するBVHから、歩行と縦・横の剣運動を抽出し、歩行および横斬り・返し斬り・振り下ろし・引っ掛け払いに用いました。足運びや胴・利き腕の角度をオリジナルのゲームリグへ適用し、それぞれの攻撃判定時間に合わせて再生します。 [CMU Graphics Lab Motion Capture Database](https://mocap.cs.cmu.edu/) · [対応する公開デモ](https://www.youtube.com/watch?v=8UaJI9E-YtM)

| クリップ | 計測試技と採取区間 | 利用箇所 |
| --- | --- | --- |
| 歩行 | 02_01・65–195フレーム | 腰・胸の揺れ、腕振り、遊脚の上がり方 |
| 縦振り | 02_07・118–325フレーム | 振り下ろしの軌道 |
| 横振り | 02_07・820–1045フレーム | 横斬り・返し斬り・引っ掛け払いの軌道 |

120HzのBVHから各13個に間引き、CMUのZYX回転をXYZ格納のラジアン値としました。胸はLowerBack・Spine・Spine1の合成です。移動量はゲームが制御し、計測からは関節角度を使用します。フェンシング、鍛冶、連続写真は比較用資料です。

射撃の弓弦と魔法の飛翔体を作るため、競技映像、鐘の演奏、波紋、火山灰の広がり、磁性流体、光の分光を調べました。各遠隔技をプレビューで選択すると、用いた資料へのリンクが表示されます。ソースの詳細とクレジットは `video-references.js` を参照してください。

## 検証コマンド

```powershell
node npc/check-roster.mjs
node npc/review-sheet.mjs npc/review/current three-quarter back walk attack recovery
npm.cmd test
```

[33体のチェック表と2巡分のモデル・モーション比較](CHECKS.md)
