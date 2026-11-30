# EMBER Combat Study の Android 版

`ember-combat/game.html` とゲームのソースから、タッチ操作付きの Android APK を生成します。

## APK を作る

Windows で Node.js 22.12 以上、JDK 21、Android SDK を用意します。Android Studio の SDK Manager で Android 16（API 36）、Android SDK Build-Tools 36.0.0、Android SDK Platform-Tools をインストールします。SDK が標準の場所にない場合は `ANDROID_HOME` を SDK のパスに設定します。`JAVA_HOME` は JDK 21 を指定してください。

```powershell
cd going_mobile
.\build-apk.bat
```

初回は npm と Gradle の依存関係をダウンロードします。生成先は `output\EMBER-Combat-Study-debug.apk` です。デバッグ署名済みなので、Android Studio のエミュレーターや USB デバッグを許可した端末に `adb install -r` でインストールできます。インストールには Android 7.0（API 24）以上、ゲームの3D描画には WebGL 2 が動作する Android System WebView が必要です。

```powershell
adb install -r .\output\EMBER-Combat-Study-debug.apk
```

## タップ操作をテストする

Android Studio の Device Manager でエミュレーターを起動するか、USB デバッグを許可した Android 端末を接続します。次の BAT は生成済み APK を選択した端末へインストールして起動し、アプリ内の WebView にタッチ入力を送ります。進行データを気にせず実行できるよう、検証には専用のエミュレーターを使ってください。

```powershell
.\test-touch.bat
# 複数台接続中は adb devices で表示されるシリアルを指定
.\test-touch.bat --serial emulator-5554
```

開始・一時停止などの画面遷移と、戦闘中の位置、カメラ、装備、HP、召喚、魔法などの変化を検証します。実行結果は `output\test-android\results.json` に保存されます。失敗時には、取得できた画面を同じフォルダーの `failure.png` に保存します。

端末を接続できない場合も、同じケースを Chrome または Edge のモバイルエミュレーションで実行できます。

```powershell
npm.cmd ci
npm.cmd run build:web
.\test-touch.bat --web
```

ブラウザーでの結果は `output\test-web\results.json` に保存されます。

## 戦闘でのタッチ操作

スマートフォンを横向きに持って操作します。

| 操作 | 入力 |
| --- | --- |
| 移動、カメラ | 左右のスティックをドラッグ |
| 通常攻撃、強攻撃、パリィ | 対応するボタンをタップ |
| ガード | ガードを押し続ける |
| 回避、ダッシュ | 回避を短く押して離す。移動しながら押し続けるとダッシュ |
| ロックオン、両手持ち、回復、装備切替 | 対応するボタンをタップ |
| 召喚、魔法 | 各プレイヤーモードで表示されるボタンをタップ |

移動しながら攻撃する操作は、片方の指で移動スティックを倒し、もう片方の指で攻撃ボタンを押します。ゲームのメニューはそのままタップで操作できます。
