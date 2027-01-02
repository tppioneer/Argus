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
go test -mod=readonly -count=1 -v -run 'TestOpenCode(Session|ACP|Worker)$' ./internal/live
if ($LASTEXITCODE) { throw 'OpenCode conversation failed' }
npm.cmd ci --prefix scripts/windows/dsh --ignore-scripts --no-audit --no-fund
if ($LASTEXITCODE) { throw 'Cannot prepare DSH' }
$env:ARGUS_TEST_DSH_BIN = (Resolve-Path 'scripts/windows/dsh/node_modules/.bin').Path
go test -mod=readonly -count=1 -v -run 'Test(DshAnalysis|DshController|DshWorker|ParallelProposals)$' ./internal/live
if ($LASTEXITCODE) { throw 'DSH or parallel Git verification failed' }

# The 2.x binary and policy schema are separate from the 1.x npm package.
$archive2 = Join-Path $root "opencode-v2.zip"
Invoke-WebRequest -Uri 'https://github.com/anomalyco/opencode/releases/download/v2.6.7/opencode-windows-x64.zip' -OutFile $archive2
if ((Get-FileHash -Algorithm SHA256 $archive2).Hash -ne 'f0714eb89b2dc8390b75f1a739f7ac6bd1a873b046db6673672dd9d8d939f1c2') { throw 'OpenCode 2 archive hash mismatch' }
Expand-Archive -LiteralPath $archive2 -DestinationPath "$root/v2"
$env:ARGUS_TEST_OPENCODE = (Get-ChildItem "$root/v2" -Recurse -File -Filter opencode.exe | Select-Object -First 1).FullName
if (!$env:ARGUS_TEST_OPENCODE) { throw 'Missing OpenCode 2 executable' }
go test -mod=readonly -count=1 -v -run '^TestOpenCodeWorker$' ./internal/live
if ($LASTEXITCODE) { throw 'OpenCode 2 native worker failed' }
