# PagePilot - Script d'arrêt de tous les services
Write-Host "=============================================" -ForegroundColor Yellow
Write-Host "       PagePilot SOA - Arrêt des services    " -ForegroundColor Yellow
Write-Host "=============================================" -ForegroundColor Yellow

$ports = @(8080, 8090, 3000)
$stopped = 0
foreach ($port in $ports) {
    $conns = Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue
    if ($conns) {
        $pids = $conns | Select-Object -ExpandProperty OwningProcess -Unique | Where-Object { $_ -gt 4 }
        foreach ($p in $pids) {
            Write-Host "  [Port $port] Arrêt du processus PID $p..." -ForegroundColor Green
            Stop-Process -Id $p -Force -ErrorAction SilentlyContinue
            $stopped++
        }
    }
}

if ($stopped -eq 0) {
    Write-Host "  Aucun service n'était actif sur les ports 8080, 8090, 3000." -ForegroundColor Gray
} else {
    Write-Host "`n  Tous les services ont été arrêtés avec succès !" -ForegroundColor Green
}
Write-Host "=============================================" -ForegroundColor Yellow
