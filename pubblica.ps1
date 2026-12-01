# Pubblica una nuova versione dell'app su GitHub Pages.
# Uso (dalla cartella palestra-app):  powershell -ExecutionPolicy Bypass -File pubblica.ps1 "cosa hai cambiato"
param([string]$Messaggio = "Aggiornamento app")
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)

# 1. Aumenta il numero di versione (es. 1.0.3 -> 1.0.4) in version.js e sw.js
$verFile = Join-Path $PSScriptRoot 'js\version.js'
$swFile = Join-Path $PSScriptRoot 'sw.js'
$old = ([regex]::Match([IO.File]::ReadAllText($verFile), "'(\d+)\.(\d+)\.(\d+)'")).Groups
$new = "$($old[1].Value).$($old[2].Value).$([int]$old[3].Value + 1)"
[IO.File]::WriteAllText($verFile, "export const APP_VERSION = '$new';`n", $utf8)
$sw = [IO.File]::ReadAllText($swFile) -replace "const VERSION = '[^']*';", "const VERSION = '$new';"
[IO.File]::WriteAllText($swFile, $sw, $utf8)

# 2. Salva e invia a GitHub
git add -A
git commit -m "v${new}: $Messaggio"
git push
Write-Host ""
Write-Host "Pubblicata la versione $new. Tra 1-2 minuti sara' online: apri l'app sul telefono e tocca 'Aggiorna'." -ForegroundColor Green
