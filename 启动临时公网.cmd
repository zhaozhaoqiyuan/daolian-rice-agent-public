@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\start-local.ps1" -NoBrowser
if errorlevel 1 goto failed
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\public-access\start-public.ps1" -OpenBrowser
if errorlevel 1 goto failed
pause
exit /b 0
:failed
pause
exit /b 1
