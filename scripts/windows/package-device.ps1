#Requires -Version 7
[CmdletBinding()]
param([switch]$VerifyOnly)
$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot '../..')
$stage = Join-Path ([IO.Path]::GetTempPath()) ("ArgusKit-" + [guid]::NewGuid())
try {
    $portable = 'build/packages/Argus-Windows-x64.zip'
    $kit = 'build/packages/Argus-Device-Check.zip'
    $digest = (Get-FileHash -LiteralPath $portable).Hash.ToLowerInvariant()
    if ($digest -ne (Get-Content -LiteralPath "$portable.sha256").Split(' ')[0]) {
        throw 'Portable ZIP checksum mismatch'
    }
    $source = Join-Path $stage 'portable'
    Expand-Archive -LiteralPath $portable -DestinationPath $source
    $exe = Join-Path $source 'Argus.exe'
    $version = go run -mod=readonly -buildvcs=false ./scripts/windows/resources -verify $exe -print-version
    if ($LASTEXITCODE -ne 0 -or $version -notmatch '^\d+\.\d+\.\d+\.\d+$') {
        throw 'Cannot read portable Windows client version'
    }
    $manifest = [ordered]@{
        version = $version
        exeSha256 = (Get-FileHash -LiteralPath $exe).Hash.ToLowerInvariant()
        portableSha256 = $digest
    }
    $files = @('Argus.exe','LICENSE.txt','GO-NOTICES.txt','THIRD-PARTY-NOTICES.txt')
    $scripts = @('Check-Argus.ps1','Reading.ps1','Window.cs','Reading.cs','README.txt')
    $expected = foreach ($file in $files) { Join-Path $source $file }
    $expected += foreach ($file in $scripts) { Join-Path "$PSScriptRoot/device" $file }
    if (!$VerifyOnly) {
        $candidate = Join-Path $stage 'Argus-Device-Check.zip'
        $manifestFile = Join-Path $stage 'client.json'
        $manifest | ConvertTo-Json | Set-Content -LiteralPath $manifestFile -Encoding utf8
        Compress-Archive -LiteralPath ($expected + $manifestFile) -DestinationPath $candidate
    } else {
        $candidate = $kit
    }
    $hash = (Get-FileHash -LiteralPath $candidate).Hash.ToLowerInvariant()
    if ($VerifyOnly -and $hash -ne (Get-Content -LiteralPath "$kit.sha256").Split(' ')[0]) {
        throw 'Device ZIP checksum mismatch'
    }
    $unpacked = Join-Path $stage 'kit'
    Expand-Archive -LiteralPath $candidate -DestinationPath $unpacked
    if (@(Get-ChildItem -Force -LiteralPath $unpacked).Count -ne ($expected.Count + 1)) {
        throw 'Unexpected device kit contents'
    }
    foreach ($file in $expected) {
        $copy = Join-Path $unpacked (Split-Path $file -Leaf)
        if ((Get-FileHash -LiteralPath $copy).Hash -ne (Get-FileHash -LiteralPath $file).Hash) {
            throw "Unexpected kit file: $(Split-Path $file -Leaf)"
        }
    }
    $actual = Get-Content -LiteralPath (Join-Path $unpacked 'client.json') -Raw | ConvertFrom-Json
    foreach ($key in $manifest.Keys) {
        if ($actual.$key -ne $manifest[$key]) { throw "Device manifest differs: $key" }
    }
    if (!$VerifyOnly) {
        Move-Item -LiteralPath $candidate -Destination $kit -Force
        "$hash  Argus-Device-Check.zip" | Set-Content -Encoding ascii -LiteralPath "$kit.sha256"
    }
    Write-Host "Argus $version  $kit  $hash"
} finally {
    if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
    Pop-Location
}
