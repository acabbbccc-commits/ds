# 旧パッチの統合先

このディレクトリにJavaScriptファイルはありません。

- ST・スタン・連撃の支払いは `../combat/world.js` と `../combat/stamina-rules.js` に統合しました。
- パリィ後の致命の接近・位置合わせ・周囲の敵の退避は `../combat/riposte.js` に統合し、CombatWorldから直接実行します。
- 遠距離パリィのST強化・無敵は `../combat/ranged-parry.js`、HUDは `../ui/ranged-parry.js`、タイトル表示とテスト開始は `../ui/ranged-parry-preview.js` に統合しました。仕様は [遠距離パリィ正式仕様](../../../reference/SPEC_ranged_parry.md) を参照してください。
- 旧パッチの有効無効スイッチ、取り付け関数、取り外しAPIは廃止しました。

現在の仕様は [正式戦闘仕様](../../../reference/SPEC_combat.md)、検証は `npm test` と `npm run build` を参照してください。

- 魔女プレイヤー（旧patch4）は `../combat/witch-player.js` に統合しました。敵との魔法描画・弾幕生成は `../render/magic-effects.js` と `../combat/magic-emitter.js` を共有します。仕様・検証は [魔女プレイヤー仕様](../../patch4README.md) を参照してください。
- パリィコンボ（旧Patch6・Patch6_1）は `../combat/combo.js` に統合し、CombatWorldが管理します。入力・継続・無敵は [パリィコンボ正式仕様](../../docs/parry-combo.md) を参照してください。
