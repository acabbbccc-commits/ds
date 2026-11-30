@echo off
setlocal
pushd "%~dp0" || exit /b 1

call :build
set "EMBER_BUILD_RESULT=%ERRORLEVEL%"
if not "%EMBER_BUILD_RESULT%"=="0" echo APK build failed. 1>&2
popd
exit /b %EMBER_BUILD_RESULT%

:build
where node.exe >nul 2>&1 || goto :need_node
where npm.cmd >nul 2>&1 || goto :need_node
node -e "const [major, minor] = process.versions.node.split('.').map(Number); process.exit(major > 22 || major === 22 && minor >= 12 ? 0 : 1)" || goto :need_node

if not defined ANDROID_HOME if defined ANDROID_SDK_ROOT set "ANDROID_HOME=%ANDROID_SDK_ROOT%"
if not defined ANDROID_HOME set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"
if not exist "%ANDROID_HOME%\platforms\android-36\android.jar" goto :need_sdk
set "ANDROID_SDK_ROOT=%ANDROID_HOME%"

if defined JAVA_HOME if not exist "%JAVA_HOME%\bin\javac.exe" goto :need_jdk
if defined JAVA_HOME set "PATH=%JAVA_HOME%\bin;%PATH%"
call :check_jdk
if not errorlevel 1 goto :jdk_ready
if defined JAVA_HOME goto :need_jdk
if not exist "%ProgramFiles%\Android\Android Studio\jbr\bin\javac.exe" goto :need_jdk
set "JAVA_HOME=%ProgramFiles%\Android\Android Studio\jbr"
set "PATH=%JAVA_HOME%\bin;%PATH%"
call :check_jdk || goto :need_jdk

:jdk_ready
call npm.cmd ci --include=dev --prefer-offline --no-audit --no-fund || exit /b 1
call npm.cmd run build:web || exit /b 1

if not exist "android\gradlew.bat" (
  call "node_modules\.bin\cap.cmd" add android || exit /b 1
)
node scripts/configure-android.mjs || exit /b 1
call npm.cmd run android:sync || exit /b 1

call "android\gradlew.bat" -p "android" :app:assembleDebug || exit /b 1
if not exist "output\" mkdir "output" || exit /b 1
copy /Y "android\app\build\outputs\apk\debug\app-debug.apk" "output\EMBER-Combat-Study-debug.apk" >nul || exit /b 1
echo APK: "%CD%\output\EMBER-Combat-Study-debug.apk"
exit /b 0

:check_jdk
set "EMBER_JAVA_MAJOR="
for /f "tokens=2 delims=. " %%V in ('javac.exe -version 2^>^&1') do set "EMBER_JAVA_MAJOR=%%V"
if "%EMBER_JAVA_MAJOR%"=="21" exit /b 0
if "%EMBER_JAVA_MAJOR%"=="22" exit /b 0
if "%EMBER_JAVA_MAJOR%"=="23" exit /b 0
if "%EMBER_JAVA_MAJOR%"=="24" exit /b 0
exit /b 1

:need_node
echo Install Node.js 22.12 or newer with npm and add it to PATH. 1>&2
exit /b 1

:need_sdk
echo Android SDK Platform 36 is required. Install it in Android Studio and set ANDROID_HOME to the SDK directory. 1>&2
echo Current SDK: "%ANDROID_HOME%" 1>&2
exit /b 1

:need_jdk
echo Set JAVA_HOME to a JDK 21 directory. Gradle 8.14 also supports JDK 22 through 24. 1>&2
exit /b 1
