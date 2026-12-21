$ErrorActionPreference = "Stop"
$root = Join-Path ([System.IO.Path]::GetTempPath()) ([System.Guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $root | Out-Null
$archive = Join-Path $root "opencode.tgz"
Invoke-WebRequest -Uri 'https://registry.npmjs.org/opencode-windows-x64/-/opencode-windows-x64-1.19.6.tgz' -OutFile $archive
$sha = [System.Security.Cryptography.SHA512]::Create()
try {
  $sum = [Convert]::ToBase64String($sha.ComputeHash([System.IO.File]::ReadAllBytes($archive)))
} finally { $sha.Dispose() }
if ($sum -cne 'qCh34hNhX4yaNmOfXZXjxbai5Y/HXgTgWKaTk/5TfDEAs+0QWr9OFiebJU/J3tvZnCLktjsEMAXJsoYwKI2mxg==') { throw 'OpenCode archive hash mismatch' }
tar.exe -xzf $archive -C $root
if ($LASTEXITCODE) { throw 'Cannot unpack OpenCode' }
$env:ARGUS_TEST_OPENCODE = (Resolve-Path "$root/package/bin/opencode.exe").Path
go test -mod=readonly -count=1 -v -run 'TestOpenCode(Session|ACP)$' ./internal/live
if ($LASTEXITCODE) { throw 'OpenCode conversation failed' }
npm.cmd ci --prefix scripts/windows/dsh --ignore-scripts --no-audit --no-fund
if ($LASTEXITCODE) { throw 'Cannot prepare DSH' }
$env:ARGUS_TEST_DSH_BIN = (Resolve-Path 'scripts/windows/dsh/node_modules/.bin').Path
go test -mod=readonly -count=1 -v -run 'Test(DshAnalysis|ParallelProposals)$' ./internal/live
if ($LASTEXITCODE) { throw 'DSH or parallel Git verification failed' }
