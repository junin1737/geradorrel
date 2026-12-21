@echo off
cd /d "%~dp0"
echo Iniciando Gerador de Relatorios de Rendimentos...
start "" http://localhost:3000
node server.js
pause
