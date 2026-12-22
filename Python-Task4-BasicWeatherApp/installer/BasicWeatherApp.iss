; Inno Setup 6 script for Basic Weather App (user-level, no admin required)
[Setup]
AppName=Basic Weather App
AppVersion=2.0.0
AppPublisher=OIBSIP Python Task 4
DefaultDirName={localappdata}\Programs\BasicWeatherApp
DefaultGroupName=Basic Weather App
PrivilegesRequired=lowest
OutputDir=..\dist
OutputBaseFilename=BasicWeatherApp-Setup-2.0.0
Compression=lzma
SolidCompression=yes
WizardStyle=modern

[Files]
Source: "..\dist\BasicWeatherApp\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\Basic Weather App"; Filename: "{app}\BasicWeatherApp.exe"
Name: "{group}\Uninstall Basic Weather App"; Filename: "{uninstallexe}"

[Run]
Filename: "{app}\BasicWeatherApp.exe"; Description: "Launch Basic Weather App"; Flags: nowait postinstall skipifsilent

[UninstallRun]
Filename: "schtasks.exe"; Parameters: "/Delete /F /TN BasicWeatherApp_Alerts"; Flags: runhidden; RunOnceId: "DeleteAlertsTask"
Filename: "schtasks.exe"; Parameters: "/Delete /F /TN BasicWeatherApp_DailyBulletin"; Flags: runhidden; RunOnceId: "DeleteDailyBulletinTask"
