@echo off
cd /d "%~dp0"
set "NODE_EXE=node"
where node >nul 2>nul
if errorlevel 1 set "NODE_EXE=node"
"%NODE_EXE%" --version >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install Node.js 20 or later.
  pause
  exit /b 1
)
echo WatchRoom: http://127.0.0.1:3000/watchroom/watchroom.html
echo Keep this window open. Press Ctrl+C to stop.
"%NODE_EXE%" server.cjs
pause