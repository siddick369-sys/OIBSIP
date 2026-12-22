# User-level Windows uninstaller (preserves user config in %LOCALAPPDATA%\BasicWeatherApp unless removed manually)
$ErrorActionPreference = "SilentlyContinue"
$InstallDir = Join-Path $env:LOCALAPPDATA "Programs\BasicWeatherApp"
$Shortcut = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs\Basic Weather App.lnk"

schtasks.exe /Delete /F /TN "BasicWeatherApp_Alerts" | Out-Null
schtasks.exe /Delete /F /TN "BasicWeatherApp_DailyBulletin" | Out-Null

if (Test-Path $Shortcut) { Remove-Item $Shortcut -Force }
if (Test-Path $InstallDir) { Remove-Item $InstallDir -Recurse -Force }

Write-Output "Uninstalled Basic Weather App and removed scheduled tasks."
