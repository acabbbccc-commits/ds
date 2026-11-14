@echo off
setlocal
set "EXE_BUILD_BAT=%~f0"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -Command "$content = [IO.File]::ReadAllText($env:EXE_BUILD_BAT); $script = ($content -split '(?m)^# POWERSHELL SCRIPT\r?$', 2)[1]; & ([scriptblock]::Create($script))"
set "BUILD_RESULT=%ERRORLEVEL%"
echo.
pause
exit /b %BUILD_RESULT%
# POWERSHELL SCRIPT
$ErrorActionPreference = 'Stop'
$buildLock = $null
function Get-Sha256([string]$path) {
    $stream = [IO.File]::OpenRead($path)
    $algorithm = [Security.Cryptography.SHA256]::Create()
    try {
        [BitConverter]::ToString($algorithm.ComputeHash($stream)).Replace('-', '')
    } finally {
        $algorithm.Dispose()
        $stream.Dispose()
    }
}
try {
    $project = Join-Path ([IO.Path]::GetDirectoryName($env:EXE_BUILD_BAT)) 'ember-combat'
    Set-Location -LiteralPath $project
    $package = Get-Content -LiteralPath 'package.json' -Raw | ConvertFrom-Json
    $npm = (Get-Command npm.cmd -ErrorAction Stop).Source
    try {
        $buildLock = [IO.File]::Open((Join-Path $project '.build-exe.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
    } catch {
        throw 'Another EXE build may be running. Wait for it to finish and try again.'
    }

    $release = Join-Path $project 'release'
    if (Test-Path -LiteralPath $release) {
        Write-Host '[1/2] Backing up the current release...'
        $stamp = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
        $backup = Join-Path $project "backups\release-$stamp"
        New-Item -ItemType Directory -Path $backup -ErrorAction Stop | Out-Null
        Copy-Item -LiteralPath $release -Destination $backup -Recurse
        $checksums = @(foreach ($exe in Get-ChildItem -LiteralPath $release -Filter '*.exe' -File -Recurse) {
            $relative = $exe.FullName.Substring($release.Length + 1)
            $saved = Join-Path (Join-Path $backup 'release') $relative
            $hash = Get-Sha256 $exe.FullName
            if ($hash -ne (Get-Sha256 $saved)) {
                throw "Backup verification failed: $relative"
            }
            [pscustomobject]@{ File = $relative; SHA256 = $hash }
        })
        ConvertTo-Json -InputObject $checksums | Set-Content -LiteralPath (Join-Path $backup 'exe-checksums.json') -Encoding UTF8
        Write-Host "Backup verified: $backup"
    } else {
        Write-Host '[1/2] No existing release. Creating the first build.'
    }

    Write-Host '[2/2] Building the current source as a Windows EXE...'
    & $npm run build:exe
    if ($LASTEXITCODE -ne 0) {
        throw "EXE build failed (exit code $LASTEXITCODE)."
    }
    $artifact = $package.build.win.artifactName.Replace('${version}', $package.version).Replace('${arch}', 'x64').Replace('${ext}', 'exe')
    $output = Join-Path $release $artifact
    $exeFile = Get-Item -LiteralPath $output
    if ($exeFile.Length -eq 0) {
        throw 'The generated EXE is empty.'
    }
    Write-Host ''
    Write-Host "SUCCESS: $output" -ForegroundColor Green
} catch {
    Write-Host ''
    Write-Host "ERROR: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
} finally {
    if ($null -ne $buildLock) {
        $buildLock.Dispose()
    }
}
exit 0
