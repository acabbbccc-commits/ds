# プレイヤー行動の実キー・画面検証

実施日: 2026-10-26（日本時間）  
実施エージェント: `motion_audit`  
対象: `http://localhost:8000/ember-combat/` の静的ビルド  
参照: `../../reference/SPEC.md`、`../../reference/ds1_combat.mp4` と `../../analysis/` の抽出フレーム

## 検証方法

ゲーム画面の「入力テストモード」を開き、表示された「検証用の配置・装備」から条件を選択した。行動は Browser Use の実キー入力で実行し、画面の `KEY`、`MOTION`、`SUCCESS`、`HIT` の各行とスクリーンショットを確認した。`evaluate` によるゲーム状態変更、直接的な攻撃関数の呼び出し、成功イベントの注入は行っていない。

敵HP 9999・AI停止の配置は、連続して再現可能にするテスト用ダミーである。ダメージ計算、攻撃時間、ヒット判定、スタミナ、ガード、致命判定は通常の戦闘と同じコードを通る。

背景ブラウザーでは描画が間引かれ、画像がDOM履歴より遅れて更新されることがあった。このため「実入力から命中・モーション完了まで成立したこと」と「アニメーションの全フレームが原作と一致すること」は区別する。本表のPASSは前者であり、全フレームの一致を認定するものではない。`*-motion.jpg` は途中姿勢を狙った撮影、`*-result.jpg` / `*-verified.jpg` は実行後の画面で、画像によっては直前の表示が残っている。成立履歴の文字列は [motion-log.json](motion-log.json) にも保存した。

## 武器別の通常・強攻撃（全28組）

各セルは「実キーで開始 → 命中表示 → 成功 / 完了 → idleへ復帰」を確認。数値はテスト兵士（防御103）への一発の表示ダメージで、原作全条件での固定ダメージを意味しない。`J` はRB、`K` はRT、`F` は両手切替に対応する。

| 武器 | 1H J | 1H K | F後の2H J | F後の2H K | 主な撮影証拠 |
|---|---|---|---|---|---|
| 直剣 | PASS・33 | PASS・67 | PASS・58 | PASS・77 | `01-sword-r1.jpg`, `02-sword-r2.jpg`, `04-sword-twohand-r1.jpg`, `05-sword-twohand-r2.jpg` |
| 斧 | PASS・47 | PASS・87 | PASS・76 | PASS・99 | `06-axe-r1.jpg`, `07-axe-r2-result.jpg`, `37-axe-twohand-r1-result.jpg`, `38-axe-twohand-verified.jpg` |
| 曲剣 | PASS・27 | PASS・58 | PASS・50 | PASS・67 | `08-curved-r1-result.jpg`, `09-curved-r2-result.jpg`, `39-curved-twohand-r1-result.jpg`, `40-curved-twohand-verified.jpg` |
| メイス | PASS・43 | PASS・80 | PASS・70 | PASS・92 | `10-mace-r1-result.jpg`, `11-mace-r2-result.jpg`, `41-mace-twohand-r1-result.jpg`, `42-mace-twohand-verified.jpg` |
| 短剣 | PASS・14 | PASS・32 | PASS・26 | PASS・39 | `12-dagger-r1-result.jpg`, `13-dagger-r2-result.jpg`, `43-dagger-twohand-r1-result.jpg`, `44-dagger-twohand-verified.jpg` |
| 槍 | PASS・33 | PASS・67 | PASS・58 | PASS・77 | `14-spear-r1-result.jpg`, `15-spear-r2-result.jpg`, `45-spear-twohand-r1-result.jpg`, `46-spear-twohand-verified.jpg` |
| 特大剣 | PASS・64 | PASS・114 | PASS・126 | PASS・128 | `17-greatsword-r1-result.jpg`, `18-greatsword-r2-result.jpg`, `20-greatsword-twohand-r1-result.jpg`, `21-greatsword-twohand-r2-result.jpg` |

証拠画像の保存先はすべて [screenshots/](screenshots/)。

## 特殊攻撃・致命・移動

| SPECの行動 | 実入力と配置 | 画面で確認した結果 | 証拠（screenshots/ 配下） |
|---|---|---|---|
| 直剣の左右連撃・入力予約 | 正面 / Jを1.2秒保持後にJ | 33HPが2回。通常攻撃開始・命中・完了が2回。先行入力の予約から連撃へ移行 | `50-sword-combo.jpg` |
| 両手持ちへの切替 | F | 「両手持ち」、左手スロット減光、盾が背中へ移動、構え変更完了 | `03-twohand-stance.jpg`, `19-greatsword-twohand-stance-result.jpg` |
| 曲剣のステップバック斬り | 曲剣 / 前倒し+J（W+J） | 専用の「ステップバック斬り」開始・27HP命中・成功完了 | `22-curved-stepback-slash-result.jpg` |
| キックとガード崩し | 盾を構えた敵 / W+J | 「キック／ガード崩し成功」、敵guardbreak、キック完了 | `23-kick-guardbreak-result.jpg` |
| ジャンプ強撃 | 正面 / W+K | ジャンプ攻撃開始・81HP命中・成功完了 | `24-jump-attack-result.jpg` |
| ダッシュ | 自由配置 / W+Space保持 | 歩行から「ダッシュ 成功 / 動作中」へ切替、スタミナ消費と前進 | `25-running-attempt.jpg`, `31-running-verified.jpg` |
| ダッシュ斬り | UIで前移動+B保持 → 実J | 「ダッシュ斬り」開始、22fの動作、成功完了 | `31-running-attack-held-result.jpg` |
| 槍の盾チク | Q+J同時保持、およびUIガード保持 → 実J | 「盾チク開始成功」、GUARDのまま刺突、33HP命中、完了 | `26-fixed-spear-poke-motion.jpg`, `28-quarter-spear-shield-poke-live.jpg` |
| バックスタブ | 背後配置 / J | 「バックスタブ」開始、122HP、「スタブ成功」、完了 | `29-backstab-result.jpg` |
| パリィ動作・失敗 | 敵攻撃反復 / タイミングが早い実R | パリィ開始後、被弾によるstagger移行と「失敗 / staggerで中断」 | `32-parry-timing.jpg`, `33-parry-attempt.jpg` |
| パリィ成立 | 0.25×、最初のidle経過45f付近を画面で読み実R | プレイヤーHP不変、「パリィ成功」、敵の仰け反り、動作完了 | `34-parry-timing-adjusted.jpg` |
| パリィ後リポスト | 上記成功後に実J | 「致命の一撃」、criticalとINVULNERABLE、165HP命中、「リポスト 成功 / 完了」 | `35-riposte-motion.jpg` |
| 落下攻撃と着地 | 空中待機配置 / 実J | plunge → landing → idle、196HP致命命中、落下攻撃完了 | `30-plunge-attack-result.jpg`, `30-plunge-verified.jpg` |
| 自由歩行 | 自由配置 / W保持 | LS前入力、歩行動作、移動、履歴「歩行 成功 / 動作中」 | `49-walk.jpg` |
| ロックオン | 3体配置 / Tab | 胸部レティクル、「ロックオン 対象捕捉成功」 | `47-lock-strafe.jpg` |
| ロック中の左右ストレイフ | Tab後にA保持 | 敵を向いた移動、履歴「ストレイフ 成功 / 動作中」 | `47-lock-strafe.jpg`, `48-lock-switch-verified.jpg` |
| ロック対象切替 | ロック中Right保持 | レティクル位置が別の敵へ移り、対象捕捉成功が追記。位置スタイルも955px→1154pxへ変化 | `48-lock-switch-verified.jpg` |
| ロック手動解除 | Tab | レティクルが非表示に復帰。解除成功イベント未記録の点を実装担当へ報告 | `48-lock-switch-verified.jpg`（解除前）、Browser Useのhidden確認 |
| 自由カメラ | 非ロック時Right保持 | 中庭グリッドとキャラクターの見える向きが変化 | `27-fixed-spear-side-motion.jpg` |

## 実画面検証から修正した問題

1. 槍の刺突中に武器がほぼ垂直に立ち、命中判定と刀身の方向が合っていなかった。`16b-spear-shield-poke-held-motion.jpg` を問題発見証拠として残した。実装担当が手首の親回転を打ち消し、刺突を前方、斬りを判定と同じ掃引、振り下ろしを上→前→下へ補正した。修正後の再操作は `26-fixed-spear-poke-*`, `27-fixed-spear-side-*`。
2. QとJの同時入力時に、前フレームのguardだけを参照して盾チクにならなかった。行動処理前に当該フレームのガードを反映する修正後、「盾チク開始成功」とGUARD継続を確認した。
3. Browser Useは同一タブの長押しと追加キーを直列化するため、保持中の別キー追加を通常APIだけでは再現できなかった。失敗試行 `25-running-attempt.jpg` ではダッシュ解除後にJが届いて通常攻撃になった。実装担当がテスト用の保持入力UIを追加し、ゲームの通常判定へ保持入力を流した状態で実Jを追加してダッシュ斬りを確認した。このテスト補助を使用した事実を上表に明記した。

## 親エージェントの別担当

防御各種（物理100%・削り・大盾・両手武器ガード）、ガード移動、ガード崩れ、被弾と強靭、軽/中/重ロール、バックステップ、重量超過、ニンジャフリップ、アイテム/詠唱、瀕死・死亡、属性・状態異常は親エージェントがIABで実キー・画面検証を実施している。[defense-checks.md](defense-checks.md) と [defense-evidence.json](defense-evidence.json) を合わせて参照すること。親担当の画像は `defense-*.jpg`、`item-*.jpg`、`status-*.jpg` 等。

巨大ダミーの頭部落下致命と呪死反応は親担当の追加検証に含まれる（`plunge-giant-head.jpg` 等）。装備補正の全組合せ等は別の数値検証対象で、本表の実キー検証だけで成功済みとは扱っていない。

骨格モーションとSEは参考資料から作った手付け・合成音の近似である。原作のモーションデータや録音を流用しておらず、実機の全フレーム・全音色の一致は未検証。
