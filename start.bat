@echo off
cd /d "%~dp0"
if not exist package.json (
  echo Ошибка: запускайте start.bat из распакованной папки techshop, где лежат server.js и package.json
  pause
  exit /b
)
if not exist node_modules call npm install
node server.js
pause
