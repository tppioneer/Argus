#Requires -Version 7
# Only the test process started by windows-walkthrough.mjs can be resized here.
param(
    [Parameter(Mandatory)][int] $ProcessId,
    [Parameter(Mandatory)][ValidateSet(1000,1280,1340)][int] $Width,
    [Parameter(Mandatory)][ValidateSet(600,720,836)][int] $Height
)
$ErrorActionPreference = 'Stop'
if (!$IsWindows -or $env:GITHUB_ACTIONS -ne 'true') { throw 'Requires Windows CI' }
$expected = (Resolve-Path (Join-Path $PSScriptRoot '../../build/capture/Argus.exe')).Path
$process = Get-Process -Id $ProcessId
if ($process.Path -ne $expected) { throw 'Not the Argus capture process' }
Add-Type -TypeDefinition (Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'device/Window.cs'))
[ArgusWindow]::Resize($ProcessId, $Width, $Height) | ConvertTo-Json -Compress -Depth 5
