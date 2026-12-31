#Requires -Version 7
# Run from the repository root. Only the production executable enters the zip.
param([switch]$VerifyWindow)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$env:GOOS = 'windows'
$env:GOARCH = 'amd64'
$env:CGO_ENABLED = '0'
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
Copy-Item 'LICENSE' "$dir/LICENSE.txt"
# Keep notices for the modules actually linked into the Windows build.
$format = '{{if .Module}}{{if not .Module.Main}}{{.Module.Path}}|{{.Module.Version}}|{{.Module.Dir}}{{end}}{{end}}'
$modules = go list -mod=readonly -buildvcs=false -tags production -deps -f $format ./cmd/acpdiag
$root = go env GOROOT
$notices = [Collections.Generic.List[string]]::new()
$notices.Add('Go runtime')
$notices.Add([IO.File]::ReadAllText((Join-Path $root 'LICENSE')))
foreach ($item in ($modules | Where-Object { $_ } | Sort-Object -Unique)) {
    $name, $version, $moduleDir = $item.Split('|')
    $notices.Add("$name $version")
    foreach ($license in (Get-ChildItem -LiteralPath $moduleDir -File | Where-Object { $_.Name -match '^(LICENSE|COPYING|NOTICE|AUTHORS)' } | Sort-Object Name)) {
        $notices.Add($license.Name)
        $notices.Add([IO.File]::ReadAllText($license.FullName))
    }
}
$notices | Set-Content -Encoding UTF8 -LiteralPath "$dir/GO-NOTICES.txt"
Compress-Archive -LiteralPath @($exe, "$dir/README.txt", "$dir/LICENSE.txt", "$dir/GO-NOTICES.txt") -DestinationPath $zip -Force
$hash = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLowerInvariant()
"$hash  $(Split-Path $zip -Leaf)" | Set-Content "$zip.sha256" -Encoding ascii
