@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo install Node 22+ from nodejs.org & pause & exit /b 1)
if not exist node_modules call npm install
call npm run build
if "%ADMIN_PASS%"=="" set ADMIN_PASS=smoke
node backend/server.js
pause
