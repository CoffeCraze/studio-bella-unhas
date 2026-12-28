# Executa os testes do Studio Bella Unhas (unitários + ponta a ponta).
# Pré-requisito: Node.js 22+ e dependências instaladas (npm install).
# Uso: powershell -NoProfile -ExecutionPolicy Bypass -File "tests\run-tests.ps1"
$ErrorActionPreference = 'Continue'

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$node = (Get-Command node -ErrorAction SilentlyContinue | Select-Object -First 1).Source
if (-not $node) {
  $fallback = Join-Path $env:ProgramFiles 'nodejs\node.exe'
  if (Test-Path $fallback) { $node = $fallback }
}
if (-not $node) {
  Write-Host 'Node.js nao encontrado. Instale o Node.js 22+ e rode "npm install" na pasta do projeto.' -ForegroundColor Yellow
  exit 2
}
Write-Host "Node: $node"

if (-not (Test-Path (Join-Path $root 'node_modules'))) {
  Write-Host 'Dependencias ausentes. Rode "npm install" na pasta do projeto primeiro.' -ForegroundColor Yellow
  exit 2
}

$failed = 0

# 1) Testes unitarios (regras da agenda, servico com concorrencia/CAS e API)
Write-Host "`n[1/2] Testes unitarios..." -ForegroundColor Cyan
& $node --test tests/unit
if ($LASTEXITCODE -ne 0) { $failed++ }

# 2) Teste ponta a ponta no Chrome/Edge (sobe o servidor local com armazenamento em memoria)
Write-Host "`n[2/2] Teste ponta a ponta (E2E)..." -ForegroundColor Cyan
& $node tests/e2e/run-e2e.js
if ($LASTEXITCODE -ne 0) { $failed++ }

if ($failed -gt 0) {
  Write-Host "`nResultado final: $failed etapa(s) com falha." -ForegroundColor Red
  exit 1
}
Write-Host "`nResultado final: todos os testes passaram." -ForegroundColor Green
exit 0
