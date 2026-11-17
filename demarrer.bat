@echo off
title PagePilot SOA - Demarrage
cd /d "%~dp0"

echo =============================================
echo        PagePilot SOA - Demarrage             
echo =============================================
echo.

:: 1. Tuer les anciens processus pour eviter les erreurs "Port already in use"
echo Liberation des ports 8080, 8090, 3000...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :8080 ^| findstr LISTENING') do taskkill /f /pid %%a >nul 2>&1
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :8090 ^| findstr LISTENING') do taskkill /f /pid %%a >nul 2>&1
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :3000 ^| findstr LISTENING') do taskkill /f /pid %%a >nul 2>&1

timeout /t 1 /nobreak >nul

set "JAVA_EXE=C:\Program Files\Java\jdk-25.0.4.1\bin\java.exe"

:: 2. Lancer Mock-Meta dans une fenetre separee
echo [1/3] Demarrage Simulateur Meta (port 8090)...
start "PagePilot - Mock Meta (8090)" "%JAVA_EXE%" "-Dserver.port=8090" -jar "%~dp0mock-meta\target\mock-meta-0.1.0-SNAPSHOT.jar"

:: 3. Lancer API Gateway dans une fenetre separee
echo [2/3] Demarrage API Gateway (port 8080)...
start "PagePilot - API Gateway (8080)" "%JAVA_EXE%" "-Dspring.profiles.active=local" -jar "%~dp0api-gateway\target\api-gateway-0.1.0-SNAPSHOT.jar"

:: 4. Lancer Frontend dans une fenetre separee
echo [3/3] Demarrage Frontend (port 3000)...
cd /d "%~dp0frontend"
start "PagePilot - Frontend (3000)" cmd /c "npm run dev -- --host"

cd /d "%~dp0"
echo.
echo =============================================
echo   TOUS LES SERVICES SONT EN COURS D'EXECUTION !
echo =============================================
echo   - Frontend Web :  http://localhost:3000
echo   - API Gateway  :  http://localhost:8080
echo   - Mock Meta    :  http://localhost:8090
echo =============================================
echo.
echo Vous pouvez fermer cette fenetre, les 3 serveurs tournent dans leurs fenetres dediees.
pause
