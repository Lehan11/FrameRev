@echo off
cd /d "%~dp0"
set "NODE_EXE=node"
where node >nul 2>nul
if errorlevel 1 set "NODE_EXE=node"
"%NODE_EXE%" --version >nul 2>nul
if errorlevel 1 (
  echo Node.js bulunamadi. Node.js 20 veya daha yeni bir surum kurulmali.
  pause
  exit /b 1
)
echo WatchRoom: http://127.0.0.1:3000/watchroom/watchroom.html
echo Bu pencere acik kalmali. Durdurmak icin Ctrl+C.
"%NODE_EXE%" server.cjs
pause