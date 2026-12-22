#Requires -Version 7
# Stage only the three distribution files. The runner's working directory is the repo root.
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$subject = git log -1 --format=%s
if ($subject -cnotmatch '^([A-Z][A-Z0-9]*-[0-9]+(?:\.[0-9]+)? · .+) · Windows (\d+\.\d+\.\d+\.\d+)$') {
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
$out = New-Item -ItemType Directory -Path build/preview
$source = $env:GITHUB_SHA
$packages = 'build/packages'
$installer = 'build/installer'
if ($version -eq '0.6.0.76') {
    # REL-01 only: preserve the already accepted GA-02 bytes, including ZIP metadata.
    $source = '31ef477f8d08eade2344b95fbde779a4bc3e31e8'
    $packages = 'releases'
    $installer = 'build/ga02'
    Expand-Archive releases/0.6.0.76/Argus-Setup-Windows-x64.zip $installer
    $expected = @(
        '5ef2389ac50e635933716566cde23d3f32e0c684952c66dd00ca3c70873810c8'
        '6a4f0e409b3b70e458c8d74417b3b5c831ade2507a40dfb2f185443d3b6b2cf3'
        'b8554d191e0e108c828a791850d4aec516cd4c83e89eb8b5fdc99d71b6037d34'
    )
}
$files = @("$installer/Argus-Setup-Windows-x64.exe", "$packages/Argus-Windows-x64.zip", "$packages/Argus-Device-Check.zip")
$checks = for ($i = 0; $i -lt $files.Count; $i++) {
    $file = $files[$i]
    $hash = (Get-FileHash $file -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($hash -ne ((Get-Content -Raw "$file.sha256") -split '\s+')[0]) { throw "Checksum mismatch for $file" }
    if ($version -eq '0.6.0.76' -and $hash -ne $expected[$i]) { throw "Unexpected GA-02 file $file" }
    Copy-Item -LiteralPath $file -Destination $out.FullName
    "$hash  $(Split-Path $file -Leaf)"
}
$checks | Set-Content "$out/SHA256SUMS.txt" -Encoding ascii
$ticket | Set-Content "$out/ticket.txt" -Encoding utf8
"version=$version" >> $env:GITHUB_OUTPUT
"source=$source" >> $env:GITHUB_OUTPUT
