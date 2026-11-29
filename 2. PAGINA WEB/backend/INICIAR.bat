@echo off
cd /d %~dp0
if not exist node_modules (echo Instalando por primera vez, espera un momento... & call npm install)
echo Abre http://localhost:3000 en tu navegador
start http://localhost:3000
npm start
pause
