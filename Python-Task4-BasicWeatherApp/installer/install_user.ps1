# User-level Windows installer (no administrator privileges required)
$ErrorActionPreference = "Stop"
$SourceDir = Join-Path $PSScriptRoot "..\dist\BasicWeatherApp"
$InstallDir = Join-Path $env:LOCALAPPDATA "Programs\BasicWeatherApp"
$StartMenu = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs"

if (-not (Test-Path (Join-Path $SourceDir "BasicWeatherApp.exe"))) {
    throw "Build not found at $SourceDir. Run PyInstaller first."
}

if (Test-Path $InstallDir) { Remove-Item $InstallDir -Recurse -Force }
Copy-Item -Path $SourceDir -Destination (Split-Path $InstallDir -Parent) -Recurse -Force

$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut((Join-Path $StartMenu "Basic Weather App.lnk"))
$Shortcut.TargetPath = Join-Path $InstallDir "BasicWeatherApp.exe"
$Shortcut.WorkingDirectory = $InstallDir
$Shortcut.Save()

Write-Output "Installed Basic Weather App to $InstallDir"
