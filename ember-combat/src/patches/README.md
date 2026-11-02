# 旧パッチの統合先

このディレクトリにJavaScriptファイルはありません。

- ST・スタン・連撃の支払いは `../combat/world.js` と `../combat/stamina-rules.js` に統合しました。
- パリィ後の致命の接近・位置合わせ・周囲の敵の退避は `../combat/riposte.js` に統合し、CombatWorldから直接実行します。
- 旧パッチの有効無効スイッチ、取り付け関数、取り外しAPIは廃止しました。

現在の仕様は [正式戦闘仕様](../../../reference/SPEC_combat.md)、検証は `npm test` と `npm run build` を参照してください。
