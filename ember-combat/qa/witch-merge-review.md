# 魔女プレイヤー正式統合の検証

- patch4.jsを撤去。src/combat/witch-player.jsからCombatWorld・Scene・HUDへ明示的に連携し、魔女用の動的なメソッド差し替えを廃止。
- 敵・プレイヤー共通の描画をsrc/render/magic-effects.js、全7遠距離攻撃の生成をsrc/combat/magic-emitter.jsへ統合。
- 既存の保存キーと割り当て移行を維持。開発APIはgameContext.witchPlayerへ変更。
- 2026-11-11の最終npm test：529件成功、失敗0。統合前519件と共通魔法・入力の追加10件。
- npm run build：ソース検査・装備検査・Viteビルド・静的配布物の出力成功。
- scripts/check-patch4.cjs：10攻撃、全入力、パリィキャンセル、致命3種、変身、追加攻撃、1/4耐久値とHUD、ワープ、時間切れ、期限同時勝利、停止、通常モード復帰が成功。
- scripts/check-witch-audio.cjs：敵とプレイヤー全10攻撃、変身後の追加攻撃、致命、キャンセル音声が成功。
- scripts/check-patch4-wave-timer.cjs：全20ウェーブ開始経路のゲージ、カウントダウン、時間切れ敗北が成功。
- scripts/check-patch4-wave-timer-static.cjs：配布index.html直開きの全20開始経路でゲージとカウントダウンを確認。

## 別の実験パッチの制約

作業中に追加されたpatch5.jsは、変更不可のarプロパティへ代入して起動時エラーを出す。魔女専用のビルドQAではscripts/witch-regression.cjsでpatch5起動を除外し、通常の配布ビルドには除外を適用していない。配布版のタイマー検証は成功したが、stderrにはpatch5の起動エラーが残る。patch5の実装は本作業で変更していない。

## 検証起動時の問題

最初のElectron直接起動では、親プロセス終了後のconsole.error出力でEPIPEのダイアログが発生した。以降はStart-Processの非表示起動と標準出力・標準エラーのファイル保存で検証し、同エラーは発生していない。

主要ログ：witch-merge-tests.log、witch-merge-build.log、witch-merge-player.log、witch-merge-audio.log、witch-merge-waves.log、witch-merge-static.log。
