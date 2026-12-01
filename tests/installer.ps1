# Installer test: silent install, check what Windows sees, run the app tests on the installed copy, uninstall, check it is gone.
# Run from the Daybook folder after desktop\build.ps1:  powershell -ExecutionPolicy Bypass -File tests\installer.ps1
# Close any open Daybook window first.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$setup = Get-ChildItem (Join-Path $root 'desktop\out') -Filter 'Daybook-*-setup.exe' | Select-Object -Last 1
$dir = Join-Path $env:LOCALAPPDATA 'Daybook'
$version = (Get-Content (Join-Path $root 'desktop\tauri.conf.json') -Raw | ConvertFrom-Json).version
$results = @()
function Check($name, $ok, $detail = '') { $script:results += [bool]$ok; Write-Host ("{0}  {1}{2}" -f ($(if ($ok) { 'PASS' } else { 'FAIL' })), $name, $(if ($detail) { "  ($detail)" } else { '' })) }
function Find-Uninstall { Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall' | ForEach-Object { Get-ItemProperty $_.PSPath } | Where-Object { $_.DisplayName -eq 'Daybook' } }
function Find-Shortcuts { @(Get-ChildItem (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs') -Recurse -Filter 'Daybook*.lnk' -ErrorAction SilentlyContinue) + @(Get-ChildItem ([Environment]::GetFolderPath('Desktop')) -Filter 'Daybook*.lnk' -ErrorAction SilentlyContinue) }

if (Get-Process -Name Daybook -ErrorAction SilentlyContinue) { throw 'Close Daybook first.' }
Check 'Installer exists and is small' ($setup.Length -lt 15MB) ("{0}, {1:N1} MB" -f $setup.Name, ($setup.Length / 1MB))
Check 'Not installed before the test' (-not (Test-Path $dir))

# install, silently, for this user only (no admin prompt)
$t = Measure-Command { Start-Process $setup.FullName -ArgumentList '/S' -Wait }
$exe = Join-Path $dir 'Daybook.exe'
Check 'Installs without admin rights' (Test-Path $exe) ("{0:N1} s into {1}" -f $t.TotalSeconds, $dir)
Check 'Uninstaller is installed' (Test-Path (Join-Path $dir 'uninstall.exe'))
$sc = Find-Shortcuts
Check 'Start menu shortcut' ($sc | Where-Object { $_.FullName -like '*Start Menu*' }) (($sc | ForEach-Object { $_.FullName }) -join '; ')
Check 'Desktop shortcut' ($sc | Where-Object { $_.DirectoryName -eq [Environment]::GetFolderPath('Desktop') })
$reg = Find-Uninstall
Check 'Listed in Windows Settings > Apps' ($reg -and $reg.DisplayVersion -eq $version -and $reg.Publisher -eq 'Daybook') ("{0} {1}, {2}" -f $reg.DisplayName, $reg.DisplayVersion, $reg.Publisher)
Check 'Apps list shows the Daybook icon' ($reg.DisplayIcon -like '*Daybook.exe*') $reg.DisplayIcon

# the installed app, through the same tests as the build
$env:DAYBOOK_EXE = $exe
Push-Location $root
try {
  node tests\desktop.mjs | Select-String 'FAIL|passed' | ForEach-Object { Write-Host "  desktop test: $_" }
  Check 'Desktop test passes on the installed app' ($LASTEXITCODE -eq 0)
  node tests\limits.mjs | Select-String 'FAIL|passed' | ForEach-Object { Write-Host "  limit test: $_" }
  Check 'Limit test passes on the installed app' ($LASTEXITCODE -eq 0)
} finally { Pop-Location; Remove-Item Env:DAYBOOK_EXE }

# uninstall, silently, and check nothing is left
Start-Process (Join-Path $dir 'uninstall.exe') -ArgumentList '/S' -Wait
for ($i = 0; $i -lt 40 -and (Test-Path $exe); $i++) { Start-Sleep -Milliseconds 250 }
Check 'Uninstall removes the app' (-not (Test-Path $exe))
Check 'Uninstall removes the shortcuts' (-not (Find-Shortcuts))
Check 'Uninstall removes the Apps list entry' (-not (Find-Uninstall))

$pass = ($results | Where-Object { $_ }).Count
Write-Host "`n$pass/$($results.Count) passed"
if ($pass -ne $results.Count) { exit 1 }
