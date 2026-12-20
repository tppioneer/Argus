[CmdletBinding()]
param(
    [ValidateSet('amd64', 'arm64')]
    [string]$Arch = 'amd64',
    [switch]$UseExistingFrontend
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Invoke-ArgusBuildStep {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Program $($Arguments -join ' ') failed (exit $LASTEXITCODE)."
    }
}

$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$object = Join-Path $root "argus_windows_$Arch.syso"
$output = Join-Path $root 'build/windows/Argus.exe'
$previous = @{
    GOOS = $env:GOOS
    GOARCH = $env:GOARCH
    CGO_ENABLED = $env:CGO_ENABLED
    ARGUS_UI_DIST = $env:ARGUS_UI_DIST
}
$removeGeneratedObject = $false
Push-Location $root
try {
    if (Test-Path -LiteralPath $object) {
        throw "Existing $object found. Check the file before trying again."
    }
    if (-not $UseExistingFrontend) {
        $npm = if ($env:OS -eq 'Windows_NT') { 'npm.cmd' } else { 'npm' }
        Push-Location (Join-Path $root 'frontend')
        try {
            Invoke-ArgusBuildStep $npm @('ci')
            Invoke-ArgusBuildStep $npm @('run', 'build')
        } finally {
            Pop-Location
        }
    }
    $env:ARGUS_UI_DIST = Join-Path $root 'frontend/dist'
    if (-not (Test-Path -LiteralPath (Join-Path $env:ARGUS_UI_DIST 'index.html') -PathType Leaf)) {
        throw 'Missing frontend/dist/index.html. Run build.ps1 without -UseExistingFrontend.'
    }

    # Run tests and helper programs on the host, even for an ARM64 cross-build.
    $env:GOOS = $null
    $env:GOARCH = $null
    $env:CGO_ENABLED = '0'
    Invoke-ArgusBuildStep 'go' @('test', '-mod=readonly', '-count=1', '-v', './internal/webui', './internal/openwith')
    $removeGeneratedObject = $true
    Invoke-ArgusBuildStep 'go' @('run', '-mod=readonly', './scripts/windows/resources', '-arch', $Arch)

    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $output) | Out-Null
    $env:GOOS = 'windows'
    $env:GOARCH = $Arch
    Invoke-ArgusBuildStep 'go' @(
        'build', '-buildvcs=false', '-mod=readonly', '-trimpath', '-tags', 'production',
        '-ldflags', '-H windowsgui -s -w', '-o', $output, '.'
    )
    $env:GOOS = $null
    $env:GOARCH = $null
    Invoke-ArgusBuildStep 'go' @('run', '-mod=readonly', './scripts/windows/resources', '-arch', $Arch, '-verify', $output)
    Write-Host "Argus V0.0.1 (windows/$Arch) $output"
} finally {
    $env:GOOS = $previous.GOOS
    $env:GOARCH = $previous.GOARCH
    $env:CGO_ENABLED = $previous.CGO_ENABLED
    $env:ARGUS_UI_DIST = $previous.ARGUS_UI_DIST
    Pop-Location
    if ($removeGeneratedObject -and (Test-Path -LiteralPath $object)) {
        Remove-Item -LiteralPath $object
    }
}
