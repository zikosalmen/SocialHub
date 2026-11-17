# PagePilot - Script de lancement automatique
$ROOT = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not $ROOT) { $ROOT = (Get-Location).Path }
Set-Location $ROOT

$JAVA = "C:\Program Files\Java\jdk-25.0.4.1\bin\java.exe"

Write-Host "=============================================" -ForegroundColor Cyan
Write-Host "       PagePilot SOA - Démarrage complet     " -ForegroundColor Cyan
Write-Host "=============================================" -ForegroundColor Cyan

# 1. Libérer les ports s'ils sont déjà occupés
$ports = @(8080, 8090, 3000)
foreach ($port in $ports) {
    $conns = Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue
    if ($conns) {
        $pids = $conns | Select-Object -ExpandProperty OwningProcess -Unique | Where-Object { $_ -gt 4 }
        foreach ($p in $pids) {
            Write-Host "  [Port $port] Libération (arrêt de l'ancien PID $p)..." -ForegroundColor Yellow
            Stop-Process -Id $p -Force -ErrorAction SilentlyContinue
        }
    }
}
Start-Sleep -Seconds 1

# 2. Vérifier que Java 25 existe
if (-not (Test-Path $JAVA)) {
    Write-Host "ERREUR : Java 25 introuvable à : $JAVA" -ForegroundColor Red
    exit 1
}

# 3. Lancer Mock-Meta (port 8090)
Write-Host "-> [1/3] Lancement de Mock-Meta (port 8090)..." -ForegroundColor Green
Start-Process -FilePath $JAVA `
    -ArgumentList "-Dserver.port=8090", "-jar", "mock-meta\target\mock-meta-0.1.0-SNAPSHOT.jar" `
    -WorkingDirectory $ROOT

# 4. Lancer API Gateway (port 8080)
Write-Host "-> [2/3] Lancement de l'API Gateway (port 8080)..." -ForegroundColor Green
Start-Process -FilePath $JAVA `
    -ArgumentList "-Dspring.profiles.active=local", "-jar", "api-gateway\target\api-gateway-0.1.0-SNAPSHOT.jar" `
    -WorkingDirectory $ROOT

# 5. Lancer Frontend (port 3000)
Write-Host "-> [3/3] Lancement du Frontend Web (port 3000)..." -ForegroundColor Green
Start-Process -FilePath "cmd.exe" `
    -ArgumentList "/c npm run dev -- --host" `
    -WorkingDirectory "$ROOT\frontend"

Write-Host "`nAttente de démarrage des services..." -ForegroundColor Cyan
Start-Sleep -Seconds 4

Write-Host "`n=============================================" -ForegroundColor Cyan
Write-Host "  PAGEPILOT EST PRÊT !                       " -ForegroundColor Green
Write-Host "=============================================" -ForegroundColor Cyan
Write-Host "  Frontend Web :  http://localhost:3000      " -ForegroundColor Yellow
Write-Host "  API Gateway  :  http://localhost:8080      " -ForegroundColor Yellow
Write-Host "  Simulateur   :  http://localhost:8090      " -ForegroundColor Yellow
Write-Host "=============================================" -ForegroundColor Cyan
