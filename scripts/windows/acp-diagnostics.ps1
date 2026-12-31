#Requires -Version 7
# Run from the repository root. Only the production executable enters the zip.
param([switch]$VerifyWindow)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$dir = New-Item -ItemType Directory -Force 'build/acp-check'
$out = New-Item -ItemType Directory -Force 'build/packages'
$zip = Join-Path $out 'Argus-ACP-Diagnostics-Windows-x64.zip'
$exe = Join-Path $dir 'Argus-ACP-Diagnostics.exe'
if ($VerifyWindow) {
    go test -mod=readonly -c -o "$dir/peer.exe" ./internal/acpdiag
    go build -mod=readonly -tags production,argus_capture -trimpath -buildvcs=false -ldflags '-H windowsgui -s -w' -o "$dir/diagnostic-check.exe" ./cmd/acpdiag
    node frontend/scripts/acp-diagnostics.mjs
}
go build -mod=readonly -tags production -trimpath -buildvcs=false -ldflags '-H windowsgui -s -w' -o $exe ./cmd/acpdiag
Copy-Item 'docs/154-acp-diagnostics.md' "$dir/README.txt"
Compress-Archive -LiteralPath @($exe, "$dir/README.txt", 'build/windows/LICENSE.txt', 'build/windows/GO-NOTICES.txt') -DestinationPath $zip -Force
$hash = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLowerInvariant()
"$hash  $(Split-Path $zip -Leaf)" | Set-Content "$zip.sha256" -Encoding ascii
