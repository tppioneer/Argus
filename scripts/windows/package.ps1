[CmdletBinding()]
param([switch]$UseExistingFrontend, [switch]$BuildCaptureHost)
$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot '../..')
try {
    & ./scripts/windows/build.ps1 -UseExistingFrontend:$UseExistingFrontend -BuildCaptureHost:$BuildCaptureHost
    $zip = 'build/packages/Argus-Windows-x64.zip'
    New-Item -ItemType Directory -Force build/packages | Out-Null
    $files = @('build/windows/Argus.exe', 'build/windows/LICENSE.txt', 'build/windows/GO-NOTICES.txt', 'build/windows/THIRD-PARTY-NOTICES.txt')
    Compress-Archive -LiteralPath $files -DestinationPath $zip -Force
    $hash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
    "$hash  Argus-Windows-x64.zip" | Set-Content -Encoding ascii -LiteralPath "$zip.sha256"
    Write-Host "$zip  $hash"
    & ./scripts/windows/package-device.ps1
} finally {
    Pop-Location
}
