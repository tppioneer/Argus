#Requires -Version 7
# Stage only verified distribution files. The runner's working directory is the repo root.
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$subject = git log -1 --format=%s
if ($subject -cnotmatch '^([A-Z][A-Z0-9]*(?:-[A-Z]+)*-[0-9]+(?:\.[0-9]+)? · .+) · Windows (\d+\.\d+\.\d+\.\d+)(?: \(#\d+\))?$') {
    Write-Host 'No completed Windows ticket in this push.'
    return
}
$ticket = $Matches[1]
$version = $Matches[2]
$frontend = (Get-Content frontend/package.json -Raw | ConvertFrom-Json).version
$client = go run -mod=readonly -buildvcs=false ./scripts/windows/resources -verify build/windows/Argus.exe -print-version
if ($client -ne $version -or ($frontend -replace '-live\.', '.') -ne $version) {
    throw 'Ticket, Windows client and frontend versions must match.'
}
$notes = & "$PSScriptRoot/release-notes.ps1" -Version $version
$out = New-Item -ItemType Directory -Path build/preview
$files = @(
    'build/installer/Argus-Setup-Windows-x64.exe'
    'build/packages/Argus-Windows-x64.zip'
    'build/packages/Argus-Device-Check.zip'
)
if ($ticket.StartsWith('AGX-11 · ')) {
    & "$PSScriptRoot/acp-diagnostics.ps1" -VerifyWindow
    $files += 'build/packages/Argus-ACP-Diagnostics-Windows-x64.zip'
}
$checks = foreach ($file in $files) {
    $hash = (Get-FileHash $file -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($hash -ne ((Get-Content -Raw "$file.sha256") -split '\s+')[0]) { throw "Checksum mismatch for $file" }
    Copy-Item -LiteralPath $file -Destination $out.FullName
    "$hash  $(Split-Path $file -Leaf)"
}
$checks | Set-Content "$out/SHA256SUMS.txt" -Encoding ascii
$notes | Set-Content "$out/changes.md" -Encoding utf8NoBOM
$ticket | Set-Content "$out/ticket.txt" -Encoding utf8
"version=$version" >> $env:GITHUB_OUTPUT
