@echo off
setlocal
chcp 65001 >nul
title FrameRev - Online
cd /d "%~dp0"
set "WATCHROOM_NODE=node"
where node >nul 2>nul
if not errorlevel 1 set "WATCHROOM_NODE=node"
set "PSModulePath="
powershell -NoProfile -Command "$ErrorActionPreference='Stop'; $file=Join-Path $env:USERPROFILE 'Documents\Codex\FrameRev-Local\ngrok-token.txt'; $secret=$null; if(Test-Path -LiteralPath $file){ try { $secret=(Get-Content -LiteralPath $file -Raw).Trim() | ConvertTo-SecureString } catch { Write-Host 'The saved token could not be read.' } }; if(!$secret){ $secret=Read-Host 'ngrok authtoken (first-time setup)' -AsSecureString; New-Item -ItemType Directory -Path (Split-Path $file) -Force | Out-Null; $secret | ConvertFrom-SecureString | Set-Content -LiteralPath $file }; $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret); try{$env:NGROK_AUTHTOKEN=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)}finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)}; try{& $env:WATCHROOM_NODE '.\online-launcher.cjs'}finally{Remove-Item Env:NGROK_AUTHTOKEN -ErrorAction SilentlyContinue}"
echo.
pause
endlocal