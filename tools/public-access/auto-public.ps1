param([switch]$OpenBrowser)
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$runtime = Join-Path $projectRoot '.runtime\public-access'
New-Item -ItemType Directory -Path $runtime -Force | Out-Null
$mutex = New-Object System.Threading.Mutex($false, 'Local\DaolianRicePublicSupervisor')
$owns = $mutex.WaitOne(0)
function Show-PublicPage {
  $urlFile = Join-Path $runtime 'public-url.txt'
  if (Test-Path -LiteralPath $urlFile) {
    $url = (Get-Content -LiteralPath $urlFile -Raw).Trim()
    if ($url -match '^https://[a-z0-9-]+\.trycloudflare\.com$') {
      $edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
      if (Test-Path -LiteralPath $edge) { Start-Process -FilePath $edge -ArgumentList $url }
      else { Start-Process $url }
    }
  }
}
if (-not $owns) {
  if ($OpenBrowser) { Show-PublicPage }
  $mutex.Dispose()
  exit
}
$PID | Set-Content -LiteralPath (Join-Path $runtime 'auto-public.pid')
$openPending = [bool]$OpenBrowser
try {
  while ($true) {
    try {
      & (Join-Path $PSScriptRoot 'start-public.ps1') *> (Join-Path $runtime 'auto-public-start.log')
      if (-not $?) { throw 'Public startup did not complete' }
      $url = (Get-Content -LiteralPath (Join-Path $runtime 'public-url.txt') -Raw).Trim()
      $result = Invoke-RestMethod -Uri ($url + '/api/health') -TimeoutSec 20
      if ($result.status -ne 'ok') { throw 'Public health check failed' }
      @("Updated: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')", 'State: online', $url) |
        Set-Content -LiteralPath (Join-Path $runtime 'status.txt') -Encoding UTF8
      if ($openPending) { Show-PublicPage; $openPending = $false }
    } catch {
      @("Updated: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')", 'State: reconnecting', $_.Exception.Message) |
        Set-Content -LiteralPath (Join-Path $runtime 'status.txt') -Encoding UTF8
    }
    Start-Sleep -Seconds 30
  }
} finally {
  $mutex.ReleaseMutex()
  $mutex.Dispose()
}
