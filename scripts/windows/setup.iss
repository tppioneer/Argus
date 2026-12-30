[Setup]
AppId=ArgusMockDesktop
AppName=Argus
AppVersion={#BuildVersion}
VersionInfoVersion={#BuildVersion}
AppPublisher=Argus
DefaultDirName={localappdata}\Programs\Argus
DefaultGroupName=Argus
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
WizardStyle=modern
SetupIconFile=Argus.ico
OutputDir={#ArtifactDir}
OutputBaseFilename=Argus-Setup-Windows-x64
Compression=lzma2
SolidCompression=yes
UninstallDisplayIcon={app}\Argus.exe
RestartApplications=no
CloseApplications=no

[Files]
Source: "{#BinaryDir}\Argus.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#BinaryDir}\LICENSE.txt"; DestDir: "{app}"; Flags: ignoreversion skipifsourcedoesntexist
Source: "{#BinaryDir}\GO-NOTICES.txt"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#BinaryDir}\THIRD-PARTY-NOTICES.txt"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\Argus"; Filename: "{app}\Argus.exe"
