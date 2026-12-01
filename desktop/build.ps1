# Builds the Daybook desktop app into desktop\out:
#   Daybook.exe                    portable, runs from anywhere
#   Daybook-2.1.1-setup.exe        installer: per user, no admin, Start menu + desktop shortcuts, uninstaller
# Needs Rust (https://rustup.rs) and the Tauri CLI (cargo install tauri-cli --version "^2" --locked).
# Windows 10/11 already include the WebView2 runtime; the installer fetches it if a PC lacks it.
# Usage (from the Daybook folder):  powershell -ExecutionPolicy Bypass -File desktop\build.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$desk = $PSScriptRoot
$dist = Join-Path $desk 'dist'

# 1. Copy exactly the app files the browser version uses (no tests, docs or proxy)
if (Test-Path $dist) { Remove-Item $dist -Recurse -Force }
New-Item -ItemType Directory -Force $dist | Out-Null
Copy-Item (Join-Path $root 'index.html') $dist
foreach ($d in 'css', 'js', 'vendor') { Copy-Item (Join-Path $root $d) $dist -Recurse }
$ocrTest = Join-Path $dist 'vendor\ocr\test.html'
if (Test-Path $ocrTest) { Remove-Item $ocrTest -Force }

# 2. Build the exe and the installer (build output can go elsewhere: set CARGO_TARGET_DIR first)
Push-Location $desk
try { cargo tauri build --bundles nsis; if ($LASTEXITCODE) { throw "cargo tauri build failed" } } finally { Pop-Location }

# 3. Collect both
$target = if ($env:CARGO_TARGET_DIR) { $env:CARGO_TARGET_DIR } else { Join-Path $desk 'target' }
$out = Join-Path $desk 'out'
New-Item -ItemType Directory -Force $out | Out-Null
$version = (Get-Content (Join-Path $desk 'tauri.conf.json') -Raw | ConvertFrom-Json).version
$setup = Get-ChildItem (Join-Path $target 'release\bundle\nsis') -Filter '*-setup.exe' | Sort-Object LastWriteTime | Select-Object -Last 1
Copy-Item $setup.FullName (Join-Path $out "Daybook-$version-setup.exe") -Force
try { Copy-Item (Join-Path $target 'release\Daybook.exe') (Join-Path $out 'Daybook.exe') -Force }
catch { Write-Warning "Daybook.exe is open, so the portable copy was not replaced. Close the app and run this again." }
Get-ChildItem $out -Filter '*.exe' | ForEach-Object { Write-Host ("{0}  {1:N1} MB" -f $_.Name, ($_.Length / 1MB)) }
