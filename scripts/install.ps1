# Puts Browser553 in your user folder with Start menu and desktop shortcuts. Needs no administrator rights.
# Your bookmarks, passwords and settings live elsewhere and are not touched.
param([string]$From = (Join-Path $PSScriptRoot 'Browser553'), [string]$Project = '', [switch]$Uninstall)
$ErrorActionPreference = 'Stop'
$to = Join-Path $env:LOCALAPPDATA 'Programs\Browser553'; $exe = Join-Path $to 'Browser553.exe'
$links = (Join-Path ([Environment]::GetFolderPath('Programs')) 'Browser553.lnk'), (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Browser553.lnk')
$key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Browser553'
if (Get-Process Browser553 -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe }) { Write-Host 'Close Browser553 first, then run this again.'; exit 1 }
if ($Uninstall) {
  foreach ($l in $links) { if (Test-Path $l) { Remove-Item $l } }
  foreach ($k in $key, 'HKCU:\Software\Classes\Browser553HTML', 'HKCU:\Software\Clients\StartMenuInternet\Browser553') { if (Test-Path $k) { Remove-Item $k -Recurse } }
  Remove-ItemProperty 'HKCU:\Software\RegisteredApplications' -Name Browser553 -ErrorAction SilentlyContinue
  if (Test-Path $to) { Remove-Item $to -Recurse -Force }
  Write-Host 'Browser553 was removed. Your data is still in %APPDATA%\Browser553.'; exit 0
}
if (-not (Test-Path (Join-Path $From 'Browser553.exe'))) { Write-Host "Browser553.exe was not found in $From"; exit 1 }
# One at a time: two installers would take the new files away from each other.
$turn = New-Object Threading.Mutex($false, 'Browser553Install'); try { [void]$turn.WaitOne(120000) } catch {}
if (Get-Process Browser553 -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe }) { Write-Host 'Close Browser553 first, then run this again.'; exit 1 }
$new = $to + '.new'; if (Test-Path $new) { Remove-Item $new -Recurse -Force }
New-Item -ItemType Directory -Force (Split-Path $to) | Out-Null
Copy-Item $From $new -Recurse
if ($Project) { [IO.File]::WriteAllText((Join-Path $new 'resources\update-root.json'), (@{ root = $Project } | ConvertTo-Json)) }
Copy-Item $PSCommandPath (Join-Path $new 'install.ps1')
# Moved aside in one step, so an old version that is still open is never left half deleted.
$old = $to + '.old'; if (Test-Path $old) { Remove-Item $old -Recurse -Force }
# A virus scanner can hold a file for a moment, so try for a while.
for ($i = 0; (Test-Path $to); $i++) { try { Move-Item $to $old; break } catch { if ($i -ge 40) { throw }; Start-Sleep -Milliseconds 500 } }
try { Move-Item $new $to } catch { if (Test-Path $old) { Move-Item $old $to }; throw }
if (Test-Path $old) { Remove-Item $old -Recurse -Force -ErrorAction SilentlyContinue }
$sh = New-Object -ComObject WScript.Shell
foreach ($l in $links) { $s = $sh.CreateShortcut($l); $s.TargetPath = $exe; $s.WorkingDirectory = $to; $s.IconLocation = "$exe,0"; $s.Save() }
New-Item $key -Force | Out-Null
$v = (Get-Item $exe).VersionInfo.ProductVersion
foreach ($p in @{ DisplayName = 'Browser553'; DisplayIcon = $exe; DisplayVersion = "$v"; Publisher = 'Browser553'; InstallLocation = $to; UninstallString = "powershell -NoProfile -ExecutionPolicy Bypass -File `"$env:TEMP\b553-uninstall.ps1`"" }.GetEnumerator()) { Set-ItemProperty $key $p.Key $p.Value }
# The remover must not sit inside the folder it removes.
Set-ItemProperty $key UninstallString "powershell -NoProfile -ExecutionPolicy Bypass -Command `"Copy-Item '$to\install.ps1' `$env:TEMP\b553-uninstall.ps1; & `$env:TEMP\b553-uninstall.ps1 -Uninstall`""
Write-Host "Installed Browser553 $v in $to"
# The updater's own copy isn't needed any more.
if ((Split-Path $From) -eq (Join-Path $env:APPDATA 'Browser553\update')) { Remove-Item $From -Recurse -Force -ErrorAction SilentlyContinue }
