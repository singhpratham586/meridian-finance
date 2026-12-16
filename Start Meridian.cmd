@echo off
setlocal
cd /d "%~dp0"
where npm.cmd >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 22.16 or newer, then open this launcher again.
  pause
  exit /b 1
)
if not exist "node_modules\.bin\vite.cmd" (
  call npm.cmd ci
  if errorlevel 1 goto failed
)
if not exist "dist\index.html" (
  call npm.cmd run build
  if errorlevel 1 goto failed
)
echo Starting Meridian in your browser. Close this window to stop the local server.
call npm.cmd run preview -- --host 127.0.0.1 --open
if errorlevel 1 goto failed
exit /b 0
:failed
echo Meridian could not start. Review the error above.
pause
exit /b 1
