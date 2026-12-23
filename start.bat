@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo install Node 24 from nodejs.org & pause & exit /b 1)
if not exist node_modules call npm install
node server.js
pause
