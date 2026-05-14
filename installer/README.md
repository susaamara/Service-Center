# Windows Installer (Inno Setup + PowerShell)

This folder contains a practical starting point for a **single .exe installer** that:

- clones the (private) Git repo
- installs/builds the app (`npm install` + `npm run build`)
- writes `.env` using installer inputs
- seeds **Super Admin** + **Admin**
- installs the backend as a **Windows service**
- creates shortcuts

## What’s included

- `installer/inno/POSInstaller.iss`: Inno Setup script (wizard UI + shortcuts + runs PowerShell)
- `installer/scripts/install.ps1`: install engine (runs as admin)
- `installer/scripts/uninstall.ps1`: uninstall engine
- `scripts/seed-install-users.js`: creates/updates Super Admin + Admin (idempotent)

## Important notes (must decide)

### 1) PostgreSQL + pgAdmin installation
`installer/scripts/install.ps1` currently **fails** if PostgreSQL is missing.

For production, you should either:

- **Bundle** PostgreSQL + pgAdmin installers in `[Files]` and run them silently, or
- **Download** the installers at runtime and run them silently

### 2) Git cloning private repositories
Passing a token in the URL is a quick start but not ideal.

Recommended production pattern:
- download a signed **release zip** from your server, or
- use a one-time token and wipe credentials right after cloning

### 3) Windows Service implementation
Your repo already has a service installer via `node-windows`:
- `npm run service:install`
- `node scripts/uninstall-windows-service.js`

If you want **NSSM**, bundle `nssm.exe` and replace the service section in `install.ps1` with:

```powershell
& "$InstallDir\tools\nssm.exe" install "POS-Server" "$env:ProgramFiles\nodejs\node.exe" "$projectDir\server.js"
& "$InstallDir\tools\nssm.exe" set "POS-Server" AppDirectory "$projectDir"
& "$InstallDir\tools\nssm.exe" start "POS-Server"
```

## Build the installer

1. Install Inno Setup 6.x
2. Open `installer/inno/POSInstaller.iss`
3. Compile

## Runtime prerequisites

- Windows 10/11
- Admin permissions (installer requires admin)
- Network access (if cloning/downloading)

