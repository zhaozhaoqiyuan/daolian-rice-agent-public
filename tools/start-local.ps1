param([switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$runtime = Join-Path $root '.runtime\local'
New-Item -ItemType Directory -Force -Path $runtime | Out-Null
Push-Location -LiteralPath $root
try {
  $node = (Get-Command node -ErrorAction SilentlyContinue).Source
  $npm = (Get-Command npm.cmd -ErrorAction SilentlyContinue).Source
  if (-not $node -or -not $npm) { throw 'Install Node.js 24 LTS, reopen this launcher, and try again.' }
  $version = [version]((& $node --version).TrimStart('v'))
  if ($version -lt [version]'22.12.0') { throw 'Node.js >= 22.12 is required. Node.js 24 LTS is recommended.' }
  if (-not (Test-Path -LiteralPath '.env.local')) {
    Copy-Item -LiteralPath '.env.example' -Destination '.env.local'
    Write-Host 'Created .env.local. Local queries work now; add Coze credentials for image and remote AI features.'
  }
  $lockHash = (Get-FileHash -LiteralPath 'package-lock.json' -Algorithm SHA256).Hash
  $hashFile = Join-Path $runtime 'installed-lock.txt'
  $oldHash = if (Test-Path -LiteralPath $hashFile) { (Get-Content -LiteralPath $hashFile -Raw).Trim() } else { '' }
  if (-not (Test-Path -LiteralPath 'node_modules\vite\package.json') -or $oldHash -ne $lockHash) {
    & $npm ci
    if ($LASTEXITCODE -ne 0) { throw 'npm ci failed. Check your Internet connection and retry.' }
    $lockHash | Set-Content -LiteralPath $hashFile
  }
  $configText = & $node --input-type=module -e "process.loadEnvFile('.env.local'); console.log(JSON.stringify({port:process.env.PORT||4317,host:process.env.HOST||'127.0.0.1'}));"
  if ($LASTEXITCODE -ne 0) { throw 'Cannot read .env.local.' }
  $config = $configText | ConvertFrom-Json
  $address = if ($config.host -eq '0.0.0.0' -or $config.host -eq '::') { '127.0.0.1' } else { $config.host }
  $url = 'http://' + $address + ':' + $config.port
  $health = $null
  try { $health = Invoke-RestMethod ($url + '/api/health') -TimeoutSec 3 } catch {}
  if ($health -and $health.mode -ne 'hybrid') { throw ('Another service is using ' + $url + '. Change PORT in .env.local.') }
  if (-not $health) {
    & $npm run build
    if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed.' }
    $entry = Join-Path $root 'server\index.mjs'
    $service = Start-Process -FilePath $node -ArgumentList @(('"' + $entry + '"')) -WorkingDirectory $root -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $runtime 'server.stdout.log') -RedirectStandardError (Join-Path $runtime 'server.stderr.log')
    $service.Id | Set-Content -LiteralPath (Join-Path $runtime 'server.pid')
    for ($i = 0; $i -lt 30; $i++) {
      Start-Sleep -Milliseconds 500
      try { $health = Invoke-RestMethod ($url + '/api/health') -TimeoutSec 2; break } catch {}
      if ($service.HasExited) { throw ('Service exited. See ' + (Join-Path $runtime 'server.stderr.log')) }
    }
  } else {
    Write-Host 'Existing service is running. Restart it after changing source code or .env.local.'
  }
  if ($health.status -ne 'ok' -or $health.mode -ne 'hybrid') { throw ('Service not ready: ' + $url) }
  Write-Host ('READY: ' + $url)
  Write-Host ('Remote credentials configured: ' + $health.configured)
  if (-not $NoBrowser) {
    $candidates = @((Join-Path ([Environment]::GetEnvironmentVariable('ProgramFiles(x86)')) 'Microsoft\Edge\Application\msedge.exe'), (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe'))
    $edge = $candidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
    if ($edge) { Start-Process -FilePath $edge -ArgumentList $url } else { Start-Process $url }
  }
} finally { Pop-Location }
