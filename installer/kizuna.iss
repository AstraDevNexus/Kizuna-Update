; Inno Setup script for the Kizuna desktop app.
; Build order: 1) npm run desktop:build   2) open this file in Inno Setup 6 (or run ISCC.exe installer\kizuna.iss)
; NOTE: this script has not been compiled or run by its author's tooling (Windows is required). Test the resulting installer before sharing it.
#define AppName "Kizuna"
#define AppVersion "1.0.0"
#define AppPublisher "CodexMatics"
#define AppExe "kizuna.exe"
#define BuildDir "..\apps\desktop\src-tauri\target\release"

[Setup]
AppId={{6B1D3C58-7B7C-4B5E-9A53-4E2C0D5F7A11}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher={#AppPublisher}
DefaultDirName={autopf}\{#AppName}
DefaultGroupName={#AppName}
UninstallDisplayIcon={app}\{#AppExe}
SetupIconFile=..\apps\desktop\src-tauri\icons\icon.ico
OutputDir=output
OutputBaseFilename=Kizuna-Setup-{#AppVersion}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
ArchitecturesInstallIn64BitMode=x64compatible
CloseApplications=yes
RestartApplications=no

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; GroupDescription: "Shortcuts:"; Flags: unchecked
Name: "autostart"; Description: "Start Kizuna when I sign in to Windows"; GroupDescription: "Startup:"; Flags: unchecked

[Files]
Source: "{#BuildDir}\{#AppExe}"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\{#AppName}"; Filename: "{app}\{#AppExe}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExe}"; Tasks: desktopicon

[Registry]
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "{#AppName}"; ValueData: """{app}\{#AppExe}"""; Flags: uninsdeletevalue; Tasks: autostart

[Run]
Filename: "{app}\{#AppExe}"; Description: "Launch {#AppName}"; Flags: nowait postinstall skipifsilent
; Your messages and settings live in your Firebase account and the app's WebView profile; uninstalling does not touch your Firebase data.
