@echo off
title POS - Server + Client
cd /d "%~dp0"
echo Starting backend (5050) and frontend (3000)...
echo Make sure .env has PORT=5050
echo.
npm run both
pause
