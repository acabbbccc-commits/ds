# Windows exe検証（2026-10-27）

## ビルド

- Windows x64、Node.js 22.19.0、Electron 45.0.0、electron-builder 26.18.0。
- `npm test`：85件成功、失敗0件。
- `npm run build:exe`：成功。Viteでソースから`dist/`を生成してから、Electronのポータブルexeを作成。
- `resources/app.asar`内の`dist/`全ファイルがビルド結果と一致することをバイト比較で確認。
- exe：`release/EMBER-Combat-Study-1.0.0-win-x64.exe`（110,350,151バイト）。
- SHA-256：`AD42974D656A93785AE7EAE9C4D8396C942B6CB5100D23ABCD3EAFC105B6A1D9`。

## 完成したポータブルexeでの確認

exeを直接起動し、Chromium DevTools Protocol経由の入力と画面取得で確認。

- 同梱された`app.asar/dist/index.html`からタイトル画面を表示。
- WebGL 2の描画コンテキストが有効で、タイトル・戦闘画面に3DモデルとHUDを表示。
- 「戦闘を始める」→一時停止→再開が成功。
- localStorageに保存した値が再読み込み後も保持されることを確認。
- HTTP/HTTPSのリクエストをブロックした状態でも、再読み込みと戦闘開始が成功。既存のGoogle Fontsの読み込みだけがブロックされ、代替フォントで動作。
- JavaScript例外0件。レンダラーから`require`と`process`は参照不可。
- 画面画像：`release/desktop-title.png`、`release/desktop-combat.png`。

初回読み込み中に確認ツールが再読み込みを行うと、元の`loadFile`が`ERR_ABORTED (-3)`で中断された。起動処理ではこの再読み込みによる中断を通常の起動失敗から除外し、その他の読み込み失敗は引き続きエラー表示する。

生成exeと確認用画像・プロファイルは`release/`に置き、Git管理から除外。ビルド設定、起動処理、依存関係のロックファイル、手順と検証記録をコミットする。
