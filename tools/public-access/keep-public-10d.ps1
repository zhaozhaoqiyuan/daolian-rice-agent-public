param([int]$Days = 10)
$ErrorActionPreference = 'Continue'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$runtime = Join-Path $root '.runtime\public-access'
$starter = Join-Path $PSScriptRoot 'start-public.ps1'
$deadline = (Get-Date).AddDays($Days)
New-Item -ItemType Directory -Path $runtime -Force | Out-Null
while ((Get-Date) -lt $deadline) {
  try {
    $h = Invoke-RestMethod 'http://127.0.0.1:4317/api/health' -TimeoutSec 5
    if ($h.status -ne 'ok') { throw 'service not ready' }
  } catch {
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $starter *> (Join-Path $runtime 'watchdog-start.log')
  }
  $pidFile = Join-Path $runtime 'tunnel.pid'
  $alive = $false
  if (Test-Path $pidFile) {
    $pidText = (Get-Content $pidFile -Raw -ErrorAction SilentlyContinue).Trim()
    if ($pidText -match '^\d+$') { $alive = [bool](Get-Process -Id ([int]$pidText) -ErrorAction SilentlyContinue) }
  }
  if (-not $alive) { & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $starter *> (Join-Path $runtime 'watchdog-start.log') }
  Start-Sleep -Seconds 30
}
