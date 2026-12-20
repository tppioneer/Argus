#Requires -Version 5.1
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true') { throw 'Only used by the CI WebView2 host' }
$profilePath = [IO.Path]::GetFullPath($env:ARGUS_TEST_HOME)
if ([IO.Path]::GetDirectoryName($profilePath) -ne $env:RUNNER_TEMP -or
    [IO.Path]::GetFileName($profilePath) -notlike 'Argus-*') { throw 'Unexpected sample directory' }
. (Join-Path $PSScriptRoot 'device/Reading.ps1')
Get-ArgusSample $profilePath | ConvertTo-Json -Compress
