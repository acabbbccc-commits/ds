# 防御・回避・反応・補助行動の実画面検証

実施日: 2026-10-26（日本時間）。親AIエージェントがIABで実施。

通常の戦闘コードを使う入力テストモードで、UIから配置だけを指定し、キー入力→画面の状態・履歴・HUD→スクリーンショットを確認した。ゲーム状態をevaluateで書き換えたり、成功イベントを注入したりしていない。生の画面履歴は [defense-evidence.json](defense-evidence.json) に保存。

## 防御と回避

| 行動 | 実操作 | 確認結果 | 証拠画像（screenshots/ 配下） |
|---|---|---|---|
| 軽量ロール | 重量20%、A+Space短押し | roll、23f、無敵表示、宙返り、完了後idle | defense-light-roll.jpg |
| 中量ロール | 重量35%、A+Space短押し | roll、32f、消費20、完了 | defense-medium-roll-fixed.jpg |
| 重量ロール | 重量75%、A+Space短押し | roll、47f、低い姿勢と長い復帰、完了 | defense-heavy-roll.jpg |
| ニンジャフリップ | 重量20%＋暗い木目、A+Space | 通常より高い宙返り。11.5f時点でもINVULNERABLE表示 | defense-ninja-flip.jpg |
| バックステップ | 方向なしSpace短押し | backstep、19f、無敵表示なし、後退 | defense-backstep.jpg |
| 重量過多 | 重量110%、A+Space | idleを維持、「重量過多：回避不可」、ST消費なし | defense-overload-rejected.jpg |
| 中盾ガード | 反復攻撃配置、Qを1.9秒保持 | HP594のまま、ST70.8、ガード成功。受け値56の消費24.2と一致 | defense-kite-guard.jpg |
| 小盾ガード | 小盾、Qを1.9秒保持 | HP561、ST62。削り33HPが発生 | defense-cracked-chip.jpg |
| 大盾ガード | 大盾、Qを1.9秒保持 | HP594のまま、ST85.1。中盾より小さい消費 | defense-tower-guard.jpg |
| 両手武器ガード | Fで両手、続いてQ | HP561、ST56.5。武器ガードの削りと低受け値、盾スロット減光 | defense-twohand-guard.jpg |
| ガード移動 | 自由配置、Q+W保持 | 前進し、「ガード移動 成功 / 動作中」が記録 | defense-guard-walk.jpg |
| ガードブレイク | ST5の配置、Q保持 | ST-19.2、guardbreak36f、腕が外へ弾かれ胸が開く | defense-guardbreak.jpg |
| 強靭と仰け反り | 強靭21の配置で反復攻撃を受ける | 初撃はidleと「強靭維持成功」、次撃はstagger17fと仰け反り | defense-poise-stagger.jpg |
| 死亡 | HP1の配置で被弾 | HP0、横倒しの死亡姿勢、「死亡 成功 / 完了」 | defense-death.jpg |
| ST枯渇・息切れ | ST-10の配置、実J | 姿勢が下がり、入力予約の後「スタミナ不足」で実行拒否 | debug-stamina-rejected.jpg |
| 先行入力の失効 | K直後にJ | 強攻撃は完了し、早すぎる通常攻撃予約は「失効 / attack」 | debug-buffer-expired.jpg |

中量ロールの初回検証では、方向キーをSpaceより先に解放するとバックステップになった。`defense-medium-roll.jpg` はこの失敗時の証拠。直前100msの移動方向を保持する修正後に再操作し、`defense-medium-roll-fixed.jpg` でrollへの遷移を確認した。

## 回復・使用・詠唱

| 行動 | 実操作 | 確認結果 | 証拠画像 |
|---|---|---|---|
| エスト瓶 | HP200配置、E | heal63f、HP500、残数5→4、「エスト回復成功」 | item-estus.jpg |
| 緑花草 | アイテム選択後E | 使用・完了、残数3→2、HUD緑の上矢印 | item-blossom.jpg |
| 炎付与 | 木炭松脂を選択後E | 使用・完了、残数減少、武器の橙色付与 | item-fire.jpg |
| 雷付与 | 黄金松脂を選択後E | 使用・完了、武器の青白い付与 | item-lightning.jpg |
| 魔法付与 | 魔法の武器を選択後E | cast、左腕を上げる姿勢、使用成功と青い付与 | item-magic.jpg |
| 鉄の体 | 選択後E | cast、使用成功、鉄色の防護 | item-ironflesh.jpg |
| 防護 | 選択後E | cast、使用成功、防護の色変化 | item-defense.jpg |

最終版のエスト再確認時は、接続中の実ゲームパッドからスティック・強攻撃入力が同時に到達した。`item-estus-final.jpg` はその混在した入力の証拠で、エスト成功の証拠には採用しない。成功の根拠は先の独立した `item-estus.jpg` と回帰テスト。後の改修で、使用中は盾を一時的に隠し、エストの小さな瓶を手に持つようにした。

## 属性・状態異常・その他

| 行動・反応 | 実操作・配置 | 確認結果 | 証拠画像 |
|---|---|---|---|
| 出血 | 蓄積80から出血攻撃を受ける | 発症、血、HP321へ大きく減少 | status-bleed.jpg |
| 毒 | 蓄積80から毒攻撃を受ける | 発症、緑ゲージ「毒 発症中」、継続減少 | status-poison.jpg |
| 猛毒 | 蓄積80から猛毒攻撃を受ける | 紫ゲージ「猛毒 発症中」、毒より速い減少 | status-toxic.jpg |
| 炎被弾 | 炎攻撃を受ける | 橙粒子、赤い画面周辺、104HP減少 | status-fire.jpg |
| 雷被弾 | 雷攻撃を受ける | 青白い粒子、赤い画面周辺、104HP減少 | status-lightning.jpg |
| 魔法被弾 | 魔法攻撃を受ける | 青い付与と粒子、104HP減少 | status-magic.jpg |
| 呪死 | 呪い蓄積配置で被弾 | 発症、結晶を模した簡易粒子、死亡へ遷移 | status-curse.jpg |
| 大型頭部落下致命 | 大型ダミー上の空中待機、実J | plunge、10000ダメージ、「頭部落下致命成功」 | plunge-giant-head.jpg |
| 距離によるロック解除 | 遠距離配置、Tab後S保持 | 捕捉→ストレイフ→距離解除、レティクル非表示 | lock-distance-release.jpg |
| 遮蔽物による捕捉拒否 | 高台遮蔽配置、実Tab | 「対象なし / 距離・遮蔽」、レティクルなし | lock-occlusion-rejected.jpg |

## 確認限界

PASSは実入力を受けてゲーム処理と表示された結果が成立したことを表す。短い粒子の全フレーム、実機の全モーション軌道、原音と合成SEの音色一致は保証しない。写真は一時点なので、数値・持続時間の厳密検証には `npm test` の45テストを併用した。パリィ・ロールの時間窓、ガード方向、1.4倍の不安定被弾、全28攻撃組、武器の前方軸、入力エッジ等を検証している。

ゲームパッドの物理ボタンの自動押下は行っていない。標準マッピングを入力テストで検証し、接続中の実パッド入力が画面履歴に現れることは確認した。
