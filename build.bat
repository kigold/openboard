@echo off
rem Build script for OpenBoard on Windows
rem Usage: build.bat [--open] [--dmg]

setlocal enabledelayedexpansion

cd /d "%~dp0"

echo === Building OpenBoard Core ===
cd core
call cargo build --release
if %errorlevel% neq 0 (
    echo Core build failed
    exit /b 1
)
cd ..

echo.
echo === Building Tauri App ===
cd app\src-tauri
call cargo build --release
if %errorlevel% neq 0 (
    echo Tauri build failed
    exit /b 1
)
cd ..\..

echo.
echo === Build Complete ===
echo Core: core\target\release\openboard.exe
echo App: app\src-tauri\target\release\openboard-app.exe

if "%1"=="--open" (
    echo.
    echo Opening app...
    start "" "app\src-tauri\target\release\openboard-app.exe"
)
