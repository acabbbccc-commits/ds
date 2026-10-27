# HTML直接起動の検証（2026-10-27）

## 原因と変更

修正前の `dist/index.html` を通常のセキュリティ設定のChromeで `file://` から開くと、ゲーム・three.jsのES Modulesと `crossorigin` 付きCSSがCORSでブロックされた。開始ボタンの処理が登録されず、3D描画も実行されなかった。

配布用JavaScriptをthree.js込みのIIFEにまとめ、HTMLでは `defer` 付きの通常のスクリプトとして読み込む。CSSは独立した相対パスのファイルとして出力し、`crossorigin` とモジュール先読みを使用しない。開発用HTMLは引き続きViteから読み込む。

## 結果

- `npm test`：86件成功。追加したテストでは、実際に生成されるHTMLの遅延読み込み、相対パスのCSS、JavaScriptの通常スクリプトとしての構文と依存ファイルの有無を検証。
- `npm run build`：成功。`dist/index.html` とルートの `index.html`・`assets/` を再生成し、双方のHTML・JavaScriptの一致をSHA-256で確認。
- Chromeの隔離した検証用プロファイルで、`dist/index.html` とルートの `index.html` をそれぞれ `file://` から直接起動。ブラウザのセキュリティ制限は無効化していない。
- HTTP/HTTPS通信をブロックした状態で、タイトル表示、CSS適用、7種類の武器設定、WebGL 2による実描画、Enterでの戦闘開始、Escでの一時停止、Enterでの再開に成功。
- どちらのHTMLでもゲーム側のJavaScript例外・読み込みエラーなし。外部Webフォントは代替フォントで表示。
- `qa/screenshots/file-url-title.png`、`file-url-combat.png` に画面を保存し、3DモデルとHUDの表示を目視確認。検証用スクリプトと詳細結果は同じ除外済みフォルダに保存。
