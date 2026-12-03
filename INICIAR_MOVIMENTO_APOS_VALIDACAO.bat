@echo off
REM NAO EXECUTAR antes de validar fisicamente sensores, motor, relés e chave de corte.
cd /d "%~dp0servidor"
set VARAL_ESP32_URL=http://192.168.4.1
set VARAL_PERMITIR_MOVIMENTO=1
node server.js
pause
