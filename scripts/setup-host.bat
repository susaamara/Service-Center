@echo off
REM ============================================
REM POS Project - Host Setup Script (Windows)
REM Run this on the new host after copying project files
REM Usage: scripts\setup-host.bat
REM ============================================

cd /d "%~dp0\.."
set PROJECT_ROOT=%cd%

echo ============================================
echo   POS Project - Host Setup (Windows)
echo   Directory: %PROJECT_ROOT%
echo ============================================

REM 1. Check Node.js
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js is not installed. Please install Node.js 18+ and try again.
    exit /b 1
)
for /f "tokens=*" %%i in ('node -v 2^>nul') do set NODE_VERSION=%%i
echo [OK] Node.js: %NODE_VERSION%

REM 2. Install root dependencies
echo.
echo [1/4] Installing server dependencies...
call npm install

REM 3. Install client dependencies
echo.
echo [2/4] Installing client dependencies...
cd client
call npm install
cd "%PROJECT_ROOT%"

REM 4. Check .env
echo.
echo [3/4] Checking .env...
if not exist .env (
    if exist .env.example (
        copy .env.example .env
        echo [WARN] .env was missing. Created from .env.example. Please edit .env with your DB and settings.
    ) else (
        echo [WARN] No .env file. Create one with: PORT, DB_HOST, DB_NAME, DB_USER, DB_PASSWORD, JWT_SECRET, etc.
    )
) else (
    echo [OK] .env exists
)

REM 5. Build client
echo.
echo [4/4] Building client...
cd client
call npm run build
cd "%PROJECT_ROOT%"

echo.
echo ============================================
echo   Setup complete.
echo ============================================
echo.
echo Next steps:
echo   1. Edit .env with correct database and server settings
echo   2. (Optional) Fresh DB:  npm run fresh-db
echo   3. Start server:         npm start
echo   4. Or dev mode:         npm run both
echo.
echo Production: npm start  (server serves client/build)
echo.
pause
