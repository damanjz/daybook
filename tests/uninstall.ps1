# Uninstall-from-Settings test: the portable exe, then install > uninstall keeping data, then install > uninstall deleting data.
# The "delete" run really deletes %LOCALAPPDATA%\app.daybook.desktop, so the person's own app data is first copied
# to a dated folder in Documents, put back by copying at the end, and the copy is kept until the restore is checked.
# If Daybook was installed before, it is installed again from the new build.
# Run from the Daybook folder after desktop\build.ps1, with Daybook closed:
#   powershell -ExecutionPolicy Bypass -File tests\uninstall.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$setup = Get-ChildItem (Join-Path $root 'desktop\out') -Filter 'Daybook-*-setup.exe' | Sort-Object LastWriteTime | Select-Object -Last 1
$dir = Join-Path $env:LOCALAPPDATA 'Daybook'
$data = Join-Path $env:LOCALAPPDATA 'app.daybook.desktop'
$keep = Join-Path ([Environment]::GetFolderPath('MyDocuments')) ('Daybook data copy ' + (Get-Date -Format 'yyyy-MM-dd HH.mm.ss'))
if (Get-Process -Name Daybook -ErrorAction SilentlyContinue) { throw 'Close Daybook first.' }
function Count-Files($p) { if (Test-Path $p) { @(Get-ChildItem -LiteralPath $p -Recurse -File -Force).Count } else { 0 } }
# the app's remover runs as a hidden PowerShell after the app exits; wait for it before touching the data folder
function Wait-Remover { for ($i = 0; $i -lt 60; $i++) { $r = Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object { $_.CommandLine -like '*-EncodedCommand*' -and $_.ProcessId -ne $PID }; if (-not $r) { return }; Start-Sleep -Milliseconds 500 } }

$wasInstalled = Test-Path (Join-Path $dir 'Daybook.exe')
$had = Test-Path $data
if ($had) {
  Copy-Item -LiteralPath $data -Destination $keep -Recurse -Force
  if ((Count-Files $keep) -ne (Count-Files $data)) { throw "Could not copy your app data to $keep; nothing was changed." }
  Write-Host "Your app data is copied to $keep"
}
$failed = 0
Push-Location $root
try {
  node tests\uninstall.mjs portable; if ($LASTEXITCODE) { $failed++ }
  foreach ($mode in 'keep', 'delete') {
    Start-Process $setup.FullName -ArgumentList '/S' -Wait
    node tests\uninstall.mjs $mode; if ($LASTEXITCODE) { $failed++ }
    Wait-Remover
  }
} finally {
  Pop-Location
  Wait-Remover
  if ($had) {
    if (Test-Path $data) { Remove-Item -LiteralPath $data -Recurse -Force }
    Copy-Item -LiteralPath $keep -Destination $data -Recurse -Force
    Start-Sleep -Seconds 2
    if ((Count-Files $data) -eq (Count-Files $keep)) { Remove-Item -LiteralPath $keep -Recurse -Force; Write-Host 'Your app data is back in place.' }
    else { Write-Host "Your app data could not be fully put back. The copy is kept in $keep" }
  }
  if ($wasInstalled -and -not (Test-Path (Join-Path $dir 'Daybook.exe'))) { Start-Process $setup.FullName -ArgumentList '/S' -Wait; Write-Host "Daybook is installed again ($($setup.Name))." }
}
if ($failed) { Write-Host "`n$failed run(s) failed"; exit 1 } else { Write-Host "`nAll uninstall runs passed" }
