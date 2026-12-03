@echo off
cd /d "%~dp0servidor"
where node >nul 2>nul
if errorlevel 1 (
  echo ERRO: Node.js 22.13 ou superior nao encontrado no PATH.
  echo Instale Node.js LTS e abra esta janela novamente.
  pause
  exit /b 1
)
if not exist node_modules call npm.cmd install
set VARAL_ESP32_URL=http://192.168.4.1
set VARAL_PERMITIR_MOVIMENTO=0
node server.js
pause
