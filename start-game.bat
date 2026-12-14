@echo off
setlocal
cd /d "%~dp0"

title Calligraphy Bobbin (G1057)

where node >nul 2>nul
if errorlevel 1 (
    if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%ProgramFiles%\nodejs;%PATH%"
    where node >nul 2>nul
    if errorlevel 1 (
        echo [ERROR] Node.js is not installed or not in PATH.
        echo Please install Node.js LTS from https://nodejs.org/ and try again.
        pause
        exit /b 1
    )
)

where npm >nul 2>nul
if errorlevel 1 (
    echo [ERROR] npm is not available in PATH.
    pause
    exit /b 1
)

echo ==================================================
echo   Calligraphy Bobbin (G1057) - Setup ^& Launch
echo ==================================================
echo.
echo [1/2] Installing dependencies...
call npm install
if errorlevel 1 (
    echo.
    echo [ERROR] npm install failed.
    pause
    exit /b 1
)

echo.
echo [2/2] Starting Vite dev server and opening browser...
echo Press Ctrl+C in this window to stop the server.
echo.
call npm run dev -- --open
if errorlevel 1 (
    echo.
    echo [ERROR] Failed to start the game server.
    pause
    exit /b 1
)

endlocal
