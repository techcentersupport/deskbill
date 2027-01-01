@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo.
echo === DeskBill Windows EXE Builder ===
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Please install Node.js LTS from https://nodejs.org and run this script again.
  pause
  exit /b 1
)

echo [1/4] Installing web app dependencies...
call npm install
if errorlevel 1 goto :error

echo [2/4] Building DeskBill web bundle...
call npx vite build --base=./
if errorlevel 1 goto :error

echo [3/4] Copying built files and icon into electron folder...
if exist electron\dist rmdir /s /q electron\dist
if not exist electron\assets mkdir electron\assets
xcopy /E /I /Y dist electron\dist >nul
copy /Y public\pwa-512x512.png electron\assets\icon.png >nul

echo [4/4] Installing Electron packager and building Windows .exe files...
pushd electron
call npm install
if errorlevel 1 (
  popd
  goto :error
)
call npm run dist:win
if errorlevel 1 (
  popd
  goto :error
)
popd

echo.
echo Done! Your Windows .exe files are ready in electron\release\
start "" explorer "%~dp0electron\release"
pause
exit /b 0

:error
echo.
echo Build failed. See the error message above for details.
pause
exit /b 1
