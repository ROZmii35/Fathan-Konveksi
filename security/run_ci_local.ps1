# Reproduksi lokal langkah-langkah .github/workflows/security-ci.yml (tanpa GitHub Actions).
# Jalankan dari root proyek:  & .\security\run_ci_local.ps1
# Hasil ditulis ke security/reports/ci-local.log
$ErrorActionPreference = 'Continue'
$root = Split-Path $PSScriptRoot -Parent
$py = Join-Path $root 'security\.venv\Scripts\python.exe'
$log = Join-Path $root 'security\reports\ci-local.log'
New-Item -ItemType Directory -Force (Split-Path $log) | Out-Null
"Security CI (reproduksi lokal) - $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')" | Set-Content -Encoding utf8 $log

function Langkah($job, $nama, $dir, $exe, $argList, $pola) {
  Push-Location (Join-Path $root $dir)
  $sw = [Diagnostics.Stopwatch]::StartNew()
  $out = & $exe @argList 2>&1 | Out-String
  $code = $LASTEXITCODE
  $sw.Stop()
  Pop-Location
  $ringkas = ($out -split "`r?`n" | Where-Object { $_ -match $pola -and $_ -notmatch 'CategoryInfo|RemoteException|FullyQualified|At line|\+ ' } | Select-Object -Last 2) -join ' / '
  $status = if ($code -eq 0) { 'LULUS' } else { 'GAGAL' }
  $baris = '{0,-7} | {1,-28} | {2,-6} | {3,5:N1} dtk | {4}' -f $job, $nama, $status, $sw.Elapsed.TotalSeconds, $ringkas.Trim()
  Write-Host $baris
  Add-Content -Encoding utf8 $log $baris
}

Langkah 'node'   'npm ci (backend)'            'backend'  'npm' @('ci','--no-audit','--no-fund') 'added|up to date'
Langkah 'node'   'npm audit --audit-level=high (be)'   'backend'  'npm' @('audit','--omit=dev','--audit-level=high') 'vulnerabilit'
Langkah 'node'   'npm test (backend)'          'backend'  'npm' @('test')                      '^# (pass|fail)'
Langkah 'node'   'npm ci (frontend)'           'frontend' 'npm' @('ci','--no-audit','--no-fund') 'added|up to date'
Langkah 'node'   'npm audit (frontend)'        'frontend' 'npm' @('audit','--audit-level=high') 'vulnerabilit'
Langkah 'python' 'pip install -r requirements' '.'        $py   @('-m','pip','install','-q','-r','security/requirements.txt') '.'
Langkah 'python' 'pytest security/tests'       '.'        $py   @('-m','pytest','security/tests','-q','-p','no:cacheprovider') 'passed|failed'
Langkah 'python' 'bandit (gate Medium/High)'   '.'        $py   @('-m','bandit','-r','security','-x','security/.venv,security/reports,security/tests','-lll','-q') '.'
Langkah 'python' 'pip-audit -r requirements'   '.'        $py   @('-m','pip_audit','-r','security/requirements.txt') 'vulnerab|found'
Write-Host "Log: $log"
