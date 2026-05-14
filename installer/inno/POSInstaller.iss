; POS Installer (Inno Setup)
; Build with Inno Setup 6.x

#define AppName "Softimage POS"
#define AppVersion "1.0.0"
#define AppPublisher "Softimage"
#define AppExeName "Softimage POS"

[Setup]
AppId={{7C7E7A9C-9D52-4C13-A7E7-61E4CC1B0B9D}}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher={#AppPublisher}
DefaultDirName={autopf}\SoftimagePOS
DefaultGroupName=Softimage POS
PrivilegesRequired=admin
OutputBaseFilename=SoftimagePOS-Setup
Compression=lzma
SolidCompression=yes
WizardStyle=modern

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Files]
; Ship only installer scripts here. Your app code is cloned during install.
Source: "..\scripts\install.ps1"; DestDir: "{app}\installer\scripts"; Flags: ignoreversion
Source: "..\scripts\uninstall.ps1"; DestDir: "{app}\installer\scripts"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\Softimage POS\Open POS"; Filename: "http://localhost:5050"
Name: "{autodesktop}\Softimage POS"; Filename: "http://localhost:5050"; Tasks: desktopicon

[Tasks]
Name: "desktopicon"; Description: "Create a &desktop icon"; GroupDescription: "Additional icons:"

[Run]
; Call PowerShell installer engine after files are copied.
Filename: "powershell.exe"; \
  Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\installer\scripts\install.ps1"" -InstallDir ""{app}"" -RepoUrl ""{code:GetRepoUrl}"" -GitToken ""{code:GetGitToken}"" -DbHost ""{code:GetDbHost}"" -DbPort {code:GetDbPort} -DbName ""{code:GetDbName}"" -DbUser ""{code:GetDbUser}"" -DbPassword ""{code:GetDbPassword}"" -SuperAdminUsername ""{code:GetSAUser}"" -SuperAdminPassword ""{code:GetSAPass}"" -SuperAdminEmail ""{code:GetSAEmail}"" -AdminUsername ""{code:GetAUser}"" -AdminPassword ""{code:GetAPass}"" -AdminEmail ""{code:GetAEmail}"""; \
  Flags: waituntilterminated runhidden

[UninstallRun]
Filename: "powershell.exe"; \
  Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\installer\scripts\uninstall.ps1"" -InstallDir ""{app}"""; \
  Flags: waituntilterminated runhidden

[Code]
var
  RepoUrlPage: TInputQueryWizardPage;
  DbPage: TInputQueryWizardPage;
  UsersPage: TInputQueryWizardPage;

function GetRepoUrl(Param: string): string;
begin
  Result := RepoUrlPage.Values[0];
end;

function GetGitToken(Param: string): string;
begin
  Result := RepoUrlPage.Values[1];
end;

function GetDbHost(Param: string): string;
begin
  Result := DbPage.Values[0];
end;
function GetDbPort(Param: string): string;
begin
  Result := DbPage.Values[1];
end;
function GetDbName(Param: string): string;
begin
  Result := DbPage.Values[2];
end;
function GetDbUser(Param: string): string;
begin
  Result := DbPage.Values[3];
end;
function GetDbPassword(Param: string): string;
begin
  Result := DbPage.Values[4];
end;

function GetSAUser(Param: string): string;
begin
  Result := UsersPage.Values[0];
end;
function GetSAPass(Param: string): string;
begin
  Result := UsersPage.Values[1];
end;
function GetSAEmail(Param: string): string;
begin
  Result := UsersPage.Values[2];
end;

function GetAUser(Param: string): string;
begin
  Result := UsersPage.Values[3];
end;
function GetAPass(Param: string): string;
begin
  Result := UsersPage.Values[4];
end;
function GetAEmail(Param: string): string;
begin
  Result := UsersPage.Values[5];
end;

procedure InitializeWizard;
begin
  RepoUrlPage := CreateInputQueryPage(wpSelectDir,
    'Repository',
    'Git repository settings',
    'Enter the private repository URL. If your Git provider requires a token for HTTPS clone, paste a one-time token.'
  );
  RepoUrlPage.Add('Repo HTTPS URL', False);
  RepoUrlPage.Add('Git token (optional)', True);
  RepoUrlPage.Values[0] := 'https://your-git-host/your-org/your-repo.git';
  RepoUrlPage.Values[1] := '';

  DbPage := CreateInputQueryPage(RepoUrlPage.ID,
    'Database',
    'PostgreSQL connection settings',
    'Enter the database details. PostgreSQL must be installed and running.'
  );
  DbPage.Add('DB Host', False);
  DbPage.Add('DB Port', False);
  DbPage.Add('DB Name', False);
  DbPage.Add('DB Username', False);
  DbPage.Add('DB Password', True);
  DbPage.Values[0] := 'localhost';
  DbPage.Values[1] := '5432';
  DbPage.Values[2] := 'newpos';
  DbPage.Values[3] := 'postgres';
  DbPage.Values[4] := '';

  UsersPage := CreateInputQueryPage(DbPage.ID,
    'Users',
    'Create Super Admin and Admin accounts',
    'These accounts will be created during installation.'
  );
  UsersPage.Add('Super Admin username', False);
  UsersPage.Add('Super Admin password', True);
  UsersPage.Add('Super Admin email (optional)', False);
  UsersPage.Add('Admin username', False);
  UsersPage.Add('Admin password', True);
  UsersPage.Add('Admin email (optional)', False);
  UsersPage.Values[0] := 'superadmin';
  UsersPage.Values[1] := '';
  UsersPage.Values[2] := '';
  UsersPage.Values[3] := 'admin';
  UsersPage.Values[4] := '';
  UsersPage.Values[5] := '';
end;

