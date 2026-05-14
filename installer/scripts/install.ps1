param(
  [Parameter(Mandatory=$true)][string]$InstallDir,
  [Parameter(Mandatory=$true)][string]$RepoUrl,
  [Parameter(Mandatory=$false)][string]$GitToken,

  [Parameter(Mandatory=$true)][string]$DbHost,
  [Parameter(Mandatory=$true)][int]$DbPort,
  [Parameter(Mandatory=$true)][string]$DbName,
  [Parameter(Mandatory=$true)][string]$DbUser,
  [Parameter(Mandatory=$true)][string]$DbPassword,

  [Parameter(Mandatory=$true)][string]$SuperAdminUsername,
  [Parameter(Mandatory=$true)][string]$SuperAdminPassword,
  [Parameter(Mandatory=$false)][string]$SuperAdminEmail,

  [Parameter(Mandatory=$true)][string]$AdminUsername,
  [Parameter(Mandatory=$true)][string]$AdminPassword,
  [Parameter(Mandatory=$false)][string]$AdminEmail
)

$ErrorActionPreference = "Stop"

function Write-Info($m) { Write-Host "[POS-Installer] $m" -ForegroundColor Cyan }

function Test-Command($name) {
  $cmd = Get-Command $name -ErrorAction SilentlyContinue
  return $null -ne $cmd
}

function Ensure-Dir($p) {
  if (!(Test-Path -LiteralPath $p)) { New-Item -ItemType Directory -Path $p | Out-Null }
}

function Download-File($url, $dest) {
  Write-Info "Downloading: $url"
  Invoke-WebRequest -Uri $url -OutFile $dest -UseBasicParsing
}

function Install-NodeIfMissing {
  if (Test-Command "node" -and Test-Command "npm") {
    Write-Info "Node.js/npm already installed."
    return
  }

  $nodeMsi = Join-Path $env:TEMP "node-lts.msi"
  # NOTE: Pin this to the exact Node LTS you support in production.
  $nodeUrl = "https://nodejs.org/dist/v20.18.0/node-v20.18.0-x64.msi"
  Download-File $nodeUrl $nodeMsi

  Write-Info "Installing Node.js silently..."
  Start-Process "msiexec.exe" -ArgumentList "/i `"$nodeMsi`" /qn /norestart" -Wait -NoNewWindow
}

function Install-GitIfMissing {
  if (Test-Command "git") {
    Write-Info "Git already installed."
    return
  }

  throw "Git is required for repo cloning. Install Git for Windows or change installer to download a release ZIP instead of cloning."
}

function Install-PostgresIfMissing {
  $pgSvc = Get-Service -ErrorAction SilentlyContinue | Where-Object { $_.Name -like "postgresql*" }
  if ($pgSvc) {
    Write-Info "PostgreSQL service already present: $($pgSvc.Name)"
    return
  }

  throw "PostgreSQL not found. For production, bundle the PostgreSQL + pgAdmin installers and run them silently from here."
}

function Get-CloneUrl($url, $token) {
  if ([string]::IsNullOrWhiteSpace($token)) { return $url }
  # Token-in-URL only works for some Git providers; prefer a one-time token and remove after clone.
  if ($url -match "^https://") {
    return $url -replace "^https://", ("https://{0}@" -f $token)
  }
  return $url
}

Write-Info "Starting installation into: $InstallDir"
Ensure-Dir $InstallDir

Install-NodeIfMissing
Install-GitIfMissing
Install-PostgresIfMissing

$projectDir = Join-Path $InstallDir "app"
if (Test-Path -LiteralPath $projectDir) {
  Write-Info "Project directory exists, removing old content: $projectDir"
  Remove-Item -LiteralPath $projectDir -Recurse -Force
}

$cloneUrl = Get-CloneUrl $RepoUrl $GitToken
Write-Info "Cloning repo..."
git clone $cloneUrl $projectDir

Write-Info "Installing npm dependencies..."
Push-Location $projectDir
npm install

Write-Info "Building client..."
npm run build

$envPath = Join-Path $projectDir ".env"
Write-Info "Writing .env: $envPath"

$envContent = @"
NODE_ENV=production
PORT=5050

DB_HOST=$DbHost
DB_PORT=$DbPort
DB_NAME=$DbName
DB_USERNAME=$DbUser
DB_PASSWORD=$DbPassword

DISABLE_DEFAULT_ADMIN=1
SUPER_ADMIN_USERNAME=$SuperAdminUsername
SUPER_ADMIN_PASSWORD=$SuperAdminPassword
SUPER_ADMIN_EMAIL=$SuperAdminEmail
ADMIN_USERNAME=$AdminUsername
ADMIN_PASSWORD=$AdminPassword
ADMIN_EMAIL=$AdminEmail
"@

Set-Content -LiteralPath $envPath -Value $envContent -Encoding UTF8

Write-Info "Seeding install users (Super Admin + Admin) and default settings..."
npm run seed | Out-Host
node .\scripts\seed-install-users.js | Out-Host

Write-Info "Installing Windows Service (NSSM recommended)."
Write-Info "This repo currently has a node-windows based service installer (npm run service:install)."
Write-Info "For a NSSM-based service, update this script to call your bundled nssm.exe."

Write-Info "Installing service using existing script..."
npm run service:install | Out-Host

Pop-Location
Write-Info "Done."

