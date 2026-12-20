[CmdletBinding()]
param([switch]$UseExistingFrontend)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
function Invoke-ArgusTool {
    param([string]$Tool, [string[]]$Arguments)
    & $Tool @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Tool failed with exit code $LASTEXITCODE" }
}
Push-Location (Join-Path $PSScriptRoot '../..')
$previous = @($env:GOOS, $env:GOARCH, $env:CGO_ENABLED)
$object = 'argus_windows_amd64.syso'
$created = $false
try {
    if (-not $UseExistingFrontend) {
        $npm = if ($env:OS -eq 'Windows_NT') { 'npm.cmd' } else { 'npm' }
        Invoke-ArgusTool $npm @('--prefix', 'frontend', 'ci')
        Invoke-ArgusTool $npm @('--prefix', 'frontend', 'run', 'build')
    }
    if (-not (Test-Path 'frontend/web/index.html')) { throw 'Build the UI first.' }
    if (Test-Path $object) { throw "An existing resource file is present: $object" }
    $env:GOOS = $null
    $env:GOARCH = $null
    $env:CGO_ENABLED = '0'
    Invoke-ArgusTool go @('run','-mod=readonly','./scripts/windows/resources')
    $created = $true
    New-Item -ItemType Directory -Force 'build/windows' | Out-Null
    $env:GOOS = 'windows'
    $env:GOARCH = 'amd64'
    Invoke-ArgusTool go @('build','-mod=readonly','-tags','production','-trimpath','-buildvcs=false','-ldflags','-H windowsgui -s -w','-o','build/windows/Argus.exe','.')
    $env:GOOS = $null
    $env:GOARCH = $null
    Invoke-ArgusTool go @('run','-mod=readonly','./scripts/windows/resources','-verify','build/windows/Argus.exe')
    Copy-Item 'frontend/web/THIRD-PARTY-NOTICES.txt' 'build/windows/'
} finally {
    $env:GOOS, $env:GOARCH, $env:CGO_ENABLED = $previous
    if ($created) { Remove-Item -LiteralPath $object }
    Pop-Location
}
