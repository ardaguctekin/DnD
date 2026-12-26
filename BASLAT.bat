@echo off
setlocal
title Zar ve Kul
cd /d "%~dp0"
set "RT=%LOCALAPPDATA%\ZarVeKul"
if not exist "%RT%" mkdir "%RT%"

set "NODE=node"
node -e "process.exit(+process.versions.node.split('.')[0]>=18?0:1)" >nul 2>nul
if not errorlevel 1 goto nodeok
set "NODE=%RT%\node.exe"
if exist "%NODE%" goto nodeok
echo.
echo   Ilk kurulum: Node.js indiriliyor (nodejs.org, yaklasik 80 MB)...
curl.exe -L --fail --retry 2 -o "%RT%\node.tmp" https://nodejs.org/dist/latest-v22.x/win-x64/node.exe
if errorlevel 1 goto nodefail
move /y "%RT%\node.tmp" "%NODE%" >nul
:nodeok

set "CLOUDFLARED=%RT%\cloudflared.exe"
if exist "%CLOUDFLARED%" goto cfok
echo.
echo   Ilk kurulum: internet baglanti araci indiriliyor (Cloudflare, yaklasik 55 MB)...
curl.exe -L --fail --retry 2 -o "%RT%\cf.tmp" https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe
if errorlevel 1 goto cffail
move /y "%RT%\cf.tmp" "%CLOUDFLARED%" >nul
goto cfok
:cffail
echo   Indirilemedi, yedek baglanti yolu denenecek.
:cfok

set OPEN_BROWSER=1
"%NODE%" server\server.js
echo.
echo   Oyun kapandi.
pause
exit /b

:nodefail
echo.
echo   Node.js indirilemedi. https://nodejs.org adresinden kurup bu dosyayi yeniden ac.
pause
