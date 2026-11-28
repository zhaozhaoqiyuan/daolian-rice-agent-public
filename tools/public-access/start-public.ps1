param([switch]$OpenBrowser)
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$runtime = Join-Path $projectRoot '.runtime\public-access'
$connector = Join-Path $PSScriptRoot 'cloudflared.exe'
New-Item -ItemType Directory -Path $runtime -Force | Out-Null
if (-not (Test-Path -LiteralPath $connector)) {
  $download = 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe'
  $partial = $connector + '.download'
  try {
    Invoke-WebRequest -Uri $download -OutFile $partial -UseBasicParsing
    Move-Item -LiteralPath $partial -Destination $connector -Force
  } finally {
    if (Test-Path -LiteralPath $partial) { Remove-Item -LiteralPath $partial }
  }
}
if (-not (Test-Path -LiteralPath (Join-Path $projectRoot 'dist\index.html'))) { throw 'Build the web app with npm run build first.' }
$localUrl = 'http://127.0.0.1:4317'
try { $health = Invoke-RestMethod ($localUrl + '/api/health') -TimeoutSec 5 } catch { $health = $null }
if (-not $health) {
  $node = (Get-Command node -ErrorAction Stop).Source
  $entry = Join-Path $projectRoot 'server\index.mjs'
  $serverProcess = Start-Process -FilePath $node -ArgumentList @(('"' + $entry + '"')) -WorkingDirectory $projectRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $runtime 'server.stdout.log') -RedirectStandardError (Join-Path $runtime 'server.stderr.log') -PassThru
  $serverProcess.Id | Set-Content (Join-Path $runtime 'server.pid')
  for ($i = 0; $i -lt 20; $i++) {
    Start-Sleep -Milliseconds 500
    try { $health = Invoke-RestMethod ($localUrl + '/api/health') -TimeoutSec 2; break } catch {}
  }
}
if ($health.status -ne 'ok' -or $health.mode -ne 'hybrid') { throw 'The rice agent service is not ready on port 4317.' }
$pidFile = Join-Path $runtime 'tunnel.pid'
$tunnelProcess = $null
if (Test-Path -LiteralPath $pidFile) {
  $savedPid = [int](Get-Content -LiteralPath $pidFile -Raw).Trim()
  $candidate = Get-CimInstance Win32_Process -Filter ('ProcessId=' + $savedPid) -ErrorAction SilentlyContinue
  if ($candidate -and $candidate.ExecutablePath -eq $connector) { $tunnelProcess = $candidate }
}
$logFile = Join-Path $runtime 'tunnel.stderr.log'
if (-not $tunnelProcess) {
  $tunnelProcess = Start-Process -FilePath $connector -ArgumentList @('tunnel', '--no-autoupdate', '--url', $localUrl, '--protocol', 'http2') -WindowStyle Hidden -RedirectStandardOutput (Join-Path $runtime 'tunnel.stdout.log') -RedirectStandardError $logFile -PassThru
  $tunnelProcess.Id | Set-Content -LiteralPath $pidFile
}
$publicUrl = $null
for ($i = 0; $i -lt 45; $i++) {
  if (Test-Path -LiteralPath $logFile) {
    $logText = Get-Content -LiteralPath $logFile -Raw -ErrorAction SilentlyContinue
    if ($logText) {
      $matched = [regex]::Match($logText, 'https://[a-z0-9-]+\.trycloudflare\.com')
      if ($matched.Success) { $publicUrl = $matched.Value; break }
    }
  }
  if (-not (Get-Process -Id $tunnelProcess.Id -ErrorAction SilentlyContinue)) { throw ('Public connector stopped. Check ' + $logFile) }
  Start-Sleep -Seconds 1
}
if (-not $publicUrl) { throw ('No public URL was issued yet. Check ' + $logFile) }
$publicUrl | Set-Content -LiteralPath (Join-Path $runtime 'public-url.txt') -Encoding UTF8
$publicUrl | Set-Content -LiteralPath (Join-Path $projectRoot '公网访问地址.txt') -Encoding UTF8
$materials = 'D:\比赛\材料'
if (Test-Path -LiteralPath $materials) { $publicUrl | Set-Content -LiteralPath (Join-Path $materials '稻链智服_公网访问地址.txt') -Encoding UTF8 }
Write-Output ('PUBLIC_URL=' + $publicUrl)
Write-Output 'Keep this computer connected and running. Restarting the tunnel creates a new URL.'
if ($OpenBrowser) {
  $edgePaths = @((Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'), (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe'))
  $edge = $edgePaths | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
  if ($edge) { Start-Process -FilePath $edge -ArgumentList $publicUrl } else { Start-Process $publicUrl }
}
