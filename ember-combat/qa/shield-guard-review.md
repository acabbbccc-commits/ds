# 盾ガードの持ち方修正

確認日: 2026-10-27（日本時間）。

## ネット資料の確認

- [Dark Souls の盾受けスクリーンショット](https://stuntgranny.wordpress.com/wp-content/uploads/2013/05/dark-souls-combat.jpg)をブラウザで表示し、盾面の向きと身体との位置関係を確認。盾を寝かせず、敵へ面を向ける点を参考にした。
- [Dark Souls Remastered の別の実機画像](https://media.vandal.net/m/5-2018/20185241924_6.jpg.webp)も表示したが、盾は背中にあるため、ガード姿勢の根拠には使用していない。

実機モーションの抽出・角度の精密測定は行っていない。左前腕の配置と持ち手は、このゲームのリグ寸法に合わせた調整。

## 原因と修正

従来は左手の子である盾に肩・肘の回転が累積し、ガード時に盾面がほぼ上を向いた。

- 左手を胸前へ運び、肘を手より外側・後方に置く二関節IKを追加。
- 盾はキャラクターの正面を基準に立て、手の回転を打ち消す。
- 盾裏へ持ち手を追加し、盾の大きさに応じて手との接続位置を合わせる。
- 被弾反動では盾と手を身体側へ引き、盾面は正面を維持。
- 槍の盾チクでも攻撃姿勢の適用後に左腕と盾の構えを決める。
- 両手持ちで背負う際には、盾の回転を全軸リセット。

## 検証

`npm test`: 59/59 成功。`npm run build`: 成功。通常HTTPサーバー向けの `index.html` / `assets/` と `dist/` を更新。

追加のリグ検証では、三種の盾・四方向・歩行の全周期での盾面、胸との位置関係、握りの接続、胴体との間隔を確認。被弾反動、盾チクの全時間、敵のガード、両手持ちへの切替も確認。

ビルド済みゲームを入力テストモードで開き、UIのLB保持とカメラキーを使用して、中盾の正面・側面、小盾、大盾を目視確認。ゲーム状態の注入は行っていない。

- `screenshots/shield-guard-before.jpg`: 修正前。
- `screenshots/shield-guard-after-front.jpg`: 修正後、中盾正面。
- `screenshots/shield-guard-after-side.jpg`: 修正後、中盾側面。
- `screenshots/shield-guard-after-small.jpg`: 修正後、小盾。
- `screenshots/shield-guard-after-tower.jpg`: 修正後、大盾。
