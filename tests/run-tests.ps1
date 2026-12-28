# Executa os testes do Studio Bella Unhas no Chrome ou Edge (headless).
# Uso: powershell -NoProfile -ExecutionPolicy Bypass -File "tests\run-tests.ps1"
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$candidates = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
)
$browser = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browser) {
  Write-Host 'Navegador nao encontrado (Chrome ou Edge). Abra tests\testes.html e tests\e2e.html manualmente.' -ForegroundColor Yellow
  exit 2
}
Write-Host "Navegador: $browser"

function Get-FileUrl([string]$path) { ([System.Uri]$path).AbsoluteUri }

$failed = 0
$chromeArgs = @('--headless=new', '--disable-gpu', '--no-first-run')

# 1) Testes unitarios da camada de dados
$unitUrl = Get-FileUrl (Join-Path $PSScriptRoot 'testes.html')
$unitProfile = "--user-data-dir=$(Join-Path $env:TEMP 'bella-testes-unit')"
$outUnit = & $browser @chromeArgs $unitProfile '--virtual-time-budget=3000' '--dump-dom' $unitUrl 2>$null | Out-String
if ($outUnit -match 'RESUMO: (\d+) passaram, (\d+) falharam') {
  $p = [int]$Matches[1]; $f = [int]$Matches[2]
  if ($f -eq 0) { Write-Host "[OK]    Testes unitarios: $p passaram, $f falharam" -ForegroundColor Green }
  else { Write-Host "[FALHA] Testes unitarios: $p passaram, $f falharam" -ForegroundColor Red; $failed += $f }
} else {
  Write-Host '[FALHA] Nao foi possivel ler o resultado dos testes unitarios.' -ForegroundColor Red; $failed++
}

# 2) Teste ponta a ponta da interface (precisa de acesso a arquivos locais no iframe)
$e2eUrl = Get-FileUrl (Join-Path $PSScriptRoot 'e2e.html')
$e2eProfile = "--user-data-dir=$(Join-Path $env:TEMP 'bella-testes-e2e')"
$outE2e = & $browser @chromeArgs '--allow-file-access-from-files' $e2eProfile '--virtual-time-budget=9000' '--dump-dom' $e2eUrl 2>$null | Out-String
if ($outE2e -match 'RESUMO E2E: (\d+) passaram, (\d+) falharam') {
  $p = [int]$Matches[1]; $f = [int]$Matches[2]
  if ($f -eq 0) { Write-Host "[OK]    Teste ponta a ponta (E2E): $p passaram, $f falharam" -ForegroundColor Green }
  else {
    Write-Host "[FALHA] Teste ponta a ponta (E2E): $p passaram, $f falharam" -ForegroundColor Red
    if ($outE2e -match '(?s)<div id="log">(.*?)</div>\s*<iframe') {
      ($Matches[1] -replace '<[^>]+>', "`n").Trim() -split "`n" | Where-Object { $_.Trim() } | ForEach-Object { Write-Host "        $($_.Trim())" -ForegroundColor Red }
    }
    $failed += $f
  }
} else {
  Write-Host '[FALHA] Nao foi possivel ler o resultado do teste E2E.' -ForegroundColor Red; $failed++
}

if ($failed -gt 0) { Write-Host "`nResultado final: $failed falha(s)." -ForegroundColor Red; exit 1 }
Write-Host "`nResultado final: todos os testes passaram." -ForegroundColor Green
exit 0
