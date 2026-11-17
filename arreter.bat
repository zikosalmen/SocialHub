@echo off
title PagePilot SOA - Arret complet
cd /d "%~dp0"

echo =============================================
echo        PagePilot SOA - Arret                 
echo =============================================
echo.
echo Liberation des ports 8080, 8090, 3000...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :8080 ^| findstr LISTENING') do (
    echo Arrêt PID %%a sur port 8080
    taskkill /f /pid %%a >nul 2>&1
)
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :8090 ^| findstr LISTENING') do (
    echo Arrêt PID %%a sur port 8090
    taskkill /f /pid %%a >nul 2>&1
)
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :3000 ^| findstr LISTENING') do (
    echo Arrêt PID %%a sur port 3000
    taskkill /f /pid %%a >nul 2>&1
)

echo.
echo Tous les services sont arretes !
pause
