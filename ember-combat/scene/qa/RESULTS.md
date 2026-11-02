# カットシーン検証結果

実施日: 2026-11-01（日本時間）

- `node --test scene/tests/*.test.js`: 6件成功。
- `npm run build`: 成功。ルート `index.html` / `assets/` と `dist/` を更新。
- `node node_modules/electron/cli.js scene/qa/check.cjs`: 非表示・隔離Electronで10項目成功。ブラウザ・描画エラー0件。
- `git diff --check -- src/main.js index.html`: 問題なし。

画面検証では、2つのシーン選択、キーボードと標準ゲームパッドでの決定、長押しによる台詞の飛ばし防止、頭上の話者別吹き出し、再生・再再生・途中終了、会話中のゲーム停止、勝利後の設定ID再生とリザルト復帰、設定IDの変更と無効化、敗北時の既存リザルト、未登録IDの拒否、配布用 `file://` 起動を確認した。1440×900、390×844、960×540の描画も確認した。

`artifacts/results.json` と `artifacts/*.png` に実行結果と画像を保存している（生成物のためGit対象外）。

## 既存テストの失敗

`npm test` は391件中382件成功・9件失敗。失敗はすべて既存の `tests/patch2.test.js` で、武器の消費STなどの期待値およびナビゲーション項目数の不一致だった。この作業では同テスト・`src/patches/Patch2.js`・戦闘側の実装を変更していない。

次の比較でも、該当テストと戦闘側の依存ファイルはHEADから差分がないことを確認した。

```powershell
git diff --quiet HEAD -- tests/patch2.test.js src/patches/Patch2.js src/combat src/data src/core src/ui/menu-input.js src/ui/title-input.js
```

詳細は `artifacts/regression.log`。既存の戦闘仕様に関わるため、このカットシーン作業では修正していない。
