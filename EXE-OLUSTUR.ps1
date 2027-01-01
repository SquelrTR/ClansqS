$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Write-Host ""
Write-Host "===============================================" -ForegroundColor DarkGray
Write-Host "  Kurulum Pro - Windows EXE Setup Olusturucu" -ForegroundColor Cyan
Write-Host "===============================================" -ForegroundColor DarkGray
Write-Host ""

function Wait-AndExit([int]$code = 0) {
  Write-Host ""
  Read-Host "Cikmak icin Enter tusuna basin" | Out-Null
  exit $code
}

function Find-Tool([string]$name) {
  $cmd = Get-Command $name -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  return $null
}

try {
  $scriptDir = $PSScriptRoot
  if (-not $scriptDir) {
    $scriptDir = (Get-Location).Path
  }

  $pkgJson = Join-Path $scriptDir "package.json"
  if (-not (Test-Path -LiteralPath $pkgJson)) {
    throw "package.json bulunamadi ($scriptDir). Lutfen once ZIP dosyasini bir klasore cikarin ve tekrar deneyin."
  }

  Set-Location -LiteralPath $scriptDir
  Write-Host "Calisma klasoru: $scriptDir" -ForegroundColor DarkGray

  $sysRoot = if ($env:SystemRoot) { $env:SystemRoot } else { "C:\Windows" }
  $extraPaths = @(
    $sysRoot,
    (Join-Path $sysRoot "System32"),
    (Join-Path $sysRoot "System32\Wbem"),
    (Join-Path $sysRoot "System32\WindowsPowerShell\v1.0"),
    (Join-Path $env:ProgramFiles "nodejs")
  )
  foreach ($p in $extraPaths) {
    if ($p -and (Test-Path -LiteralPath $p) -and ($env:Path -notlike "*$p*")) {
      $env:Path = "$p;$env:Path"
    }
  }

  $nodeExe = Find-Tool "node.exe"
  if (-not $nodeExe) {
    $stdNode = Join-Path $env:ProgramFiles "nodejs\node.exe"
    if (Test-Path -LiteralPath $stdNode) {
      $env:Path = "$(Join-Path $env:ProgramFiles 'nodejs');$env:Path"
      $nodeExe = $stdNode
    }
  }

  if (-not $nodeExe) {
    Write-Host "Node.js bilgisayarinizda bulunamadi." -ForegroundColor Yellow
    $wingetExe = Find-Tool "winget.exe"
    if (-not $wingetExe -and $env:LOCALAPPDATA) {
      $cand = Join-Path $env:LOCALAPPDATA "Microsoft\WindowsApps\winget.exe"
      if (Test-Path -LiteralPath $cand) { $wingetExe = $cand }
    }
    if ($wingetExe) {
      $ans = Read-Host "Node.js LTS otomatik kurulsun mu? (E/H)"
      if ($ans -match '^[eEyY]') {
        & $wingetExe install --id OpenJS.NodeJS.LTS --exact --accept-package-agreements --accept-source-agreements
        $env:Path = "$(Join-Path $env:ProgramFiles 'nodejs');$env:Path"
        $nodeExe = Find-Tool "node.exe"
      }
    }
    if (-not $nodeExe) {
      throw "Node.js kurulu degil. https://nodejs.org adresinden Node.js LTS kurup tekrar deneyin."
    }
  }

  $nodeVer = & $nodeExe -v
  Write-Host "Node.js surumu: $nodeVer" -ForegroundColor Green

  $npmCmd = Find-Tool "npm.cmd"
  if (-not $npmCmd) { $npmCmd = Join-Path (Split-Path $nodeExe -Parent) "npm.cmd" }
  $npxCmd = Find-Tool "npx.cmd"
  if (-not $npxCmd) { $npxCmd = Join-Path (Split-Path $nodeExe -Parent) "npx.cmd" }

  if (-not (Test-Path -LiteralPath $npmCmd)) {
    throw "npm.cmd bulunamadi. Lutfen Node.js LTS kurulumunu onarin."
  }

  Write-Host ""
  Write-Host "[1/4] Bagimliliklar yukleniyor..." -ForegroundColor Cyan
  & $npmCmd install --no-audit --no-fund --legacy-peer-deps
  if ($LASTEXITCODE -ne 0) { throw "npm install basarisiz oldu (kod: $LASTEXITCODE)." }

  Write-Host ""
  Write-Host "[2/4] Electron ve paketleme araclari indiriliyor..." -ForegroundColor Cyan
  & $npmCmd install --no-save --no-audit --no-fund --legacy-peer-deps electron electron-builder
  if ($LASTEXITCODE -ne 0) { throw "Electron araclari yuklenemedi (kod: $LASTEXITCODE)." }

  Write-Host ""
  Write-Host "[3/4] Arayuz masaustu icin derleniyor..." -ForegroundColor Cyan
  & $npmCmd run build:electron
  if ($LASTEXITCODE -ne 0) { throw "Arayuz derleme basarisiz oldu (kod: $LASTEXITCODE)." }

  Write-Host ""
  Write-Host "[4/4] Windows .exe setup dosyalari olusturuluyor..." -ForegroundColor Cyan
  & $npxCmd electron-builder --config electron-builder.json --win --x64 --publish never
  if ($LASTEXITCODE -ne 0) { throw ".exe paketleme basarisiz oldu (kod: $LASTEXITCODE)." }

  $pkgVer = (Get-Content -LiteralPath "package.json" -Raw | ConvertFrom-Json).version
  Write-Host ""
  Write-Host "TAMAMLANDI!" -ForegroundColor Green
  Write-Host "Olusturulan dosyalar 'release' klasorunde:" -ForegroundColor White
  Write-Host "  - Kurulum-Pro-Setup-$pkgVer.exe (Turkce kurulum sihirbazi)" -ForegroundColor Gray
  Write-Host "  - Kurulum-Pro-Portable-$pkgVer.exe (kurulumsuz tasinabilir)" -ForegroundColor Gray

  if (Test-Path -LiteralPath "release") {
    $expExe = Join-Path $sysRoot "explorer.exe"
    if (-not (Test-Path -LiteralPath $expExe)) { $expExe = "explorer.exe" }
    Start-Process $expExe -ArgumentList (Resolve-Path -LiteralPath "release").Path
  }
  Wait-AndExit 0
}
catch {
  Write-Host ""
  Write-Host "HATA: $($_.Exception.Message)" -ForegroundColor Red
  Wait-AndExit 1
}
