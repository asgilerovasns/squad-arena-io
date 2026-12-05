@echo off
title SQUAD.IO - Ordu Arenasi Sunucusu
cd /d "%~dp0"
echo ==========================================
echo   SQUAD.IO - Ordu Arenasi Baslatiliyor...
echo ==========================================
echo.
echo Tarayici 2 saniye icinde otomatik acilacak: http://localhost:3000
echo Oyunu kapatmak istediginde bu pencereyi kapatman yeterli.
echo.
start "" /min cmd /c "timeout /t 2 /nobreak >nul & start "" http://localhost:3000"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-local.ps1" -Port 3000
pause
