param(
  [Parameter(Mandatory=$true)][string]$InstallDir
)

$ErrorActionPreference = "Stop"
function Write-Info($m) { Write-Host "[POS-Uninstall] $m" -ForegroundColor Yellow }

$projectDir = Join-Path $InstallDir "app"

if (Test-Path -LiteralPath $projectDir) {
  Push-Location $projectDir
  try {
    if (Test-Path -LiteralPath ".\scripts\uninstall-windows-service.js") {
      Write-Info "Uninstalling Windows service..."
      node .\scripts\uninstall-windows-service.js | Out-Host
    }
  } catch {
    Write-Info "Service uninstall failed (continuing): $($_.Exception.Message)"
  } finally {
    Pop-Location
  }
}

if (Test-Path -LiteralPath $InstallDir) {
  Write-Info "Removing install dir: $InstallDir"
  Remove-Item -LiteralPath $InstallDir -Recurse -Force
}

Write-Info "Uninstall finished."

