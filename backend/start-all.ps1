# WILP-NEXUS: Start both Express (port 5000) and NestJS (port 3000)
Write-Host "`n=== Killing ALL node processes ===" -ForegroundColor Yellow
taskkill /F /IM node.exe 2>$null
Start-Sleep -Seconds 3

Write-Host "=== Starting Express server (port 5000) ===" -ForegroundColor Green
Start-Process -FilePath "node" -ArgumentList "server.js" -WorkingDirectory $PSScriptRoot -WindowStyle Minimized
Write-Host "  Waiting for Express + embedded MongoDB..."

# Wait up to 60s for Express
for ($i = 0; $i -lt 12; $i++) {
  Start-Sleep -Seconds 5
  try { $null = Invoke-RestMethod -Uri "http://localhost:5000/api/health" -TimeoutSec 3; Write-Host "  Express (5000): OK" -ForegroundColor Green; break } catch {}
  if ($i -eq 11) { Write-Host "  Express (5000): FAILED to start" -ForegroundColor Red }
}

Write-Host "`n=== Starting NestJS server (port 3000) ===" -ForegroundColor Green
Start-Process -FilePath "npx" -ArgumentList "@nestjs/cli","start" -WorkingDirectory $PSScriptRoot -WindowStyle Minimized
Write-Host "  Waiting for NestJS to compile + start..."

# Wait up to 90s for NestJS
for ($i = 0; $i -lt 18; $i++) {
  Start-Sleep -Seconds 5
  try { $null = Invoke-RestMethod -Uri "http://localhost:3000/api/ping" -TimeoutSec 3; Write-Host "  NestJS  (3000): OK" -ForegroundColor Green; break } catch {}
  if ($i -eq 17) { Write-Host "  NestJS  (3000): FAILED to start" -ForegroundColor Red }
}

Write-Host "`n=== All done ===" -ForegroundColor Cyan
