#Requires -Version 7
[CmdletBinding()]
param([switch]$VerifyInstallation)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$current = Join-Path $root 'build/windows'
$output = Join-Path $root 'build/installer'
$name = 'Argus-Setup-Windows-x64.exe'
$compiler = (Get-Command iscc.exe -ErrorAction SilentlyContinue).Source
if (!$compiler) { $compiler = Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 6/ISCC.exe' }
if (!(Test-Path $compiler)) { throw 'Install Inno Setup 6 before packaging.' }

function Build-ArgusSetup([string]$sourceDir, [string]$artifactDir) {
    $version = (Get-Item (Join-Path $sourceDir 'Argus.exe')).VersionInfo.ProductVersion
    if ($version -notmatch '^\d+\.\d+\.\d+\.\d+$') { throw "Unexpected version $version" }
    Write-Host "Compiling installer $version"
    & $compiler /Qp "/DBuildVersion=$version" "/DBinaryDir=$sourceDir" "/DArtifactDir=$artifactDir" (Join-Path $PSScriptRoot 'setup.iss')
    if ($LASTEXITCODE -ne 0) { throw 'Installer compilation failed' }
}
Build-ArgusSetup $current $output
$setup = Join-Path $output $name
$hash = (Get-FileHash $setup).Hash.ToLowerInvariant()
"$hash  $name" | Set-Content -Encoding ascii "$setup.sha256"
if (!$VerifyInstallation) { return }

# Never install or launch binaries against a developer's desktop profile.
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
    throw 'Installation walkthrough requires an isolated GitHub-hosted runner'
}
$stage = New-Item -ItemType Directory -Path (Join-Path $env:RUNNER_TEMP "ArgusSetup-$([guid]::NewGuid())")
$target = Join-Path $stage.FullName 'Installed'
$profileDir = (New-Item -ItemType Directory -Path (Join-Path $stage.FullName 'Profile')).FullName
$database = Join-Path $profileDir '.argus/db/argus.db'
$previous = Join-Path $stage.FullName 'Previous'
$archive = Join-Path $root '.baseline/m01/releases/Argus-Windows-x64.zip'
if ((Get-FileHash $archive).Hash -ne 'fe433302334169691a9ff16505cf918ca1f5ffb32d1d757ad00114c723dca916') {
    throw 'Unexpected M01 archive'
}
Expand-Archive -LiteralPath $archive -DestinationPath $previous
Build-ArgusSetup $previous $previous

function Invoke-ArgusInstaller([string]$file, [string]$options) {
    $process = Start-Process -FilePath $file -ArgumentList "/VERYSILENT /NORESTART /SUPPRESSMSGBOXES $options" -PassThru -Wait
    if ($process.ExitCode -ne 0) { throw "Setup process failed: $($process.ExitCode)" }
}
function Confirm-ArgusInstall([string]$installer, [string]$expected) {
    Invoke-ArgusInstaller $installer "/NOICONS /DIR=`"$target`""
    $files = @('Argus.exe','GO-NOTICES.txt','THIRD-PARTY-NOTICES.txt')
    # Packages before LIC-01 (such as M01) have no licence file.
    if (Test-Path (Join-Path $expected 'LICENSE.txt')) { $files += 'LICENSE.txt' }
    foreach ($file in $files) {
        if ((Get-FileHash (Join-Path $target $file)).Hash -ne (Get-FileHash (Join-Path $expected $file)).Hash) {
            throw "Unexpected file after installation: $file"
        }
    }
}
function Open-ArgusProfile([string]$profileDir, [string]$programDir = $target, [switch]$CheckDiagnostics) {
    $database = Join-Path $profileDir '.argus/db/argus.db'
    $previousProfile = $env:USERPROFILE
    try {
        $env:USERPROFILE = $profileDir
        $process = Start-Process (Join-Path $programDir 'Argus.exe') -WorkingDirectory $programDir -PassThru
        for ($i = 0; $i -lt 120; $i++) {
            $process.Refresh()
            if ($process.HasExited) { throw 'Installed client exited during startup' }
            if ($process.MainWindowHandle -ne 0 -and (Test-Path $database)) { break }
            Start-Sleep -Milliseconds 250
        }
        Start-Sleep -Seconds 2
        if ($CheckDiagnostics) {
            $process.Refresh()
            $info = $process.MainModule.FileVersionInfo
            if ($info.FileDescription -ne 'Argus' -or $info.ProductName -ne 'Argus' -or $process.MainWindowTitle -ne 'Argus') {
                throw 'Expected Argus file, product and window labels'
            }
            $memory = $process.PrivateMemorySize64
            $handles = $process.HandleCount
        }
        if (!$process.CloseMainWindow() -or !$process.WaitForExit(15000) -or $process.ExitCode -ne 0) {
            throw 'Installed client did not close normally'
        }
        if ($CheckDiagnostics) {
            $logs = Get-ChildItem (Join-Path $profileDir '.argus/log') -Filter 'performance-*.jsonl' | Sort-Object Name
            $samples = @($logs | Get-Content | ForEach-Object { ConvertFrom-Json -InputObject $_ })
            if (!$samples.Count -or $samples[0].Event -ne 'start') { throw 'Missing startup diagnostics' }
            if ($samples[-1].Event -ne 'exit') { throw 'Missing shutdown diagnostics' }
            if ($samples[-1].Run -ne $samples[0].Run) { throw 'Unexpected diagnostics run identity' }
            if ($samples[-1].Version -ne $info.ProductVersion) { throw 'Unexpected diagnostics version' }
            $groups = $samples[-1].Groups | ForEach-Object { "$($_.Role)=$($_.Count)" }
            Write-Host "Argus exit groups $groups"
            $hostCounters = $samples[-1].Groups | Where-Object Role -eq 'argus'
            if ($hostCounters.Count -ne 1 -or $hostCounters.PrivateBytes -le 0 -or $hostCounters.Handles -le 0) {
                throw 'Missing Windows process counters'
            }
            Write-Host "Argus diagnostics before close private=$memory handles=$handles, exit private=$($hostCounters.PrivateBytes) handles=$($hostCounters.Handles), bytes=$(($logs | Measure-Object Length -Sum).Sum)"
        }
        if ((Get-Item $database).Length -le 0) { throw 'No profile database' }
    } finally {
        $env:USERPROFILE = $previousProfile
        if ($process -and !$process.HasExited) { $process.Kill() }
    }
}
$verifier = Join-Path $stage.FullName 'verify-profile.exe'
Push-Location $root
try {
    go build -mod=readonly -o $verifier ./scripts/windows/profilecheck
    if ($LASTEXITCODE -ne 0) { throw 'Cannot build the profile verifier' }
} finally {
    Pop-Location
}
function Confirm-ArgusData([string]$phase, [string]$file) {
    Push-Location $root
    try {
        $report = & $verifier $phase $file
        if ($LASTEXITCODE -ne 0) { throw "Profile check failed during $phase" }
        Write-Host $report
        return ($report | ConvertFrom-Json)
    } finally {
        Pop-Location
    }
}
Confirm-ArgusInstall (Join-Path $previous $name) $previous
Open-ArgusProfile $profileDir
$seed = Confirm-ArgusData 'seed' $database
$saved = (Get-FileHash $database).Hash
Confirm-ArgusInstall $setup $current
if ((Get-FileHash $database).Hash -ne $saved) { throw 'Upgrade changed profile' }
Open-ArgusProfile $profileDir
$database = Join-Path $profileDir '.argus/db/mock.db'
$upgrade = Confirm-ArgusData 'upgrade' $database
$backups = @(Get-ChildItem -LiteralPath (Split-Path $database) -Filter 'mock-v2-*.db' -File)
if ($backups.Count -ne 1) { throw 'Expected one v2 migration snapshot' }
$backup = Confirm-ArgusData 'backup' $backups[0].FullName
$restoredProfile = Join-Path $stage.FullName 'Restored'
$restoredDir = New-Item -ItemType Directory -Path (Join-Path $restoredProfile '.argus/db') -Force
$restoredDb = Join-Path $restoredDir.FullName 'mock.db'
Copy-Item -LiteralPath $backups[0].FullName -Destination $restoredDb
Open-ArgusProfile $restoredProfile -CheckDiagnostics
$restore = Confirm-ArgusData 'restore' $restoredDb
$saved = (Get-FileHash $database).Hash
$restoredHash = (Get-FileHash $restoredDb).Hash
Invoke-ArgusInstaller (Join-Path $target 'unins000.exe') ''
if ((Test-Path (Join-Path $target 'Argus.exe')) -or (Get-FileHash $database).Hash -ne $saved -or
    (Get-FileHash $restoredDb).Hash -ne $restoredHash) {
    throw 'Uninstall did not preserve both profiles'
}
$evidence = New-Item -ItemType Directory -Path (Join-Path $root 'build/native-display') -Force
[ordered]@{
    version = (Get-Item (Join-Path $current 'Argus.exe')).VersionInfo.ProductVersion
    installed = $true
    launches = 3
    profilesPreserved = $true
    checks = @($seed, $upgrade, $backup, $restore)
} | ConvertTo-Json -Depth 4 | Set-Content -Encoding utf8 (Join-Path $evidence.FullName 'upgrade-profile.json')
Write-Host 'M01 installation, upgrade, snapshot recovery, three launches and profile retention verified.'

# GA-02. Use the published .74 binary to create the old schema, and the
# newly built portable ZIP for its own upgrades. Never upload profile files.
function Expand-VerifiedClient([string]$source, [string]$expectedHash, [string]$to) {
    if ((Get-FileHash -LiteralPath $source).Hash -ne $expectedHash) { throw 'Unexpected client archive' }
    Expand-Archive -LiteralPath $source -DestinationPath $to
}
function Copy-ProfileFixture([string]$source, [string]$destination) {
    $dbDir = New-Item -ItemType Directory -Path (Join-Path $destination '.argus/db') -Force
    $copy = Join-Path $dbDir.FullName 'codex.db'
    if (Test-Path $copy) { throw 'Expected a new live rehearsal directory' }
    Copy-Item -LiteralPath $source -Destination $copy
    return (Join-Path $dbDir.FullName 'argus.db')
}
function Confirm-Snapshot([string]$db) {
    $folder = Split-Path $db
    $copies = @(Get-ChildItem -LiteralPath $folder -Filter 'live-v9-*.db' -File)
    if ($copies.Count -ne 1 -or (Get-ChildItem -LiteralPath $folder -Filter '*.partial' -File)) {
        throw 'Expected one finished live snapshot'
    }
    return $copies[0].FullName
}
$legacyDir = Join-Path $stage.FullName 'LegacyLive'
$portable = Join-Path $stage.FullName 'PortableProgram'
$liveProfile = Join-Path $stage.FullName 'Live'
$portableProfile = Join-Path $stage.FullName 'Portable'
$recoveredProfile = Join-Path $stage.FullName 'Recovered'
$oldZip = Join-Path $root '.baseline/live/releases/0.6.0.74/Argus-Setup-Windows-x64.zip'
Expand-VerifiedClient $oldZip '57ee90e2e3ec14a3c02e0b5c62feae7299b92aa5273c81b87a16699c1762b868' $legacyDir
$portableZip = Join-Path $root 'build/packages/Argus-Windows-x64.zip'
Expand-VerifiedClient $portableZip ((Get-Content -Raw "$portableZip.sha256") -split '\s+')[0] $portable
$version = (Get-Item (Join-Path $current 'Argus.exe')).VersionInfo.ProductVersion
if ((Get-Item (Join-Path $portable 'Argus.exe')).VersionInfo.ProductVersion -ne $version) {
    throw 'Expected portable and installer builds of the same version'
}
if ((Get-FileHash "$portable/Argus.exe").Hash -ne (Get-FileHash "$current/Argus.exe").Hash) {
    throw 'Portable application differs from the installer input'
}
Invoke-ArgusInstaller (Join-Path $legacyDir $name) "/NOICONS /DIR=`"$target`""
Open-ArgusProfile $liveProfile
$liveDb = Join-Path $liveProfile '.argus/db/codex.db'
$liveSeed = Confirm-ArgusData 'live-seed' $liveDb
$portableDb = Copy-ProfileFixture $liveDb $portableProfile
$oldHash = (Get-FileHash $liveDb).Hash
Confirm-ArgusInstall $setup $current
if ((Get-FileHash $liveDb).Hash -ne $oldHash) { throw 'Installer modified live data' }
Open-ArgusProfile $liveProfile
if (Test-Path $liveDb) { throw 'Legacy live database still active' }
$liveDb = Join-Path $liveProfile '.argus/db/argus.db'
if (-not (Test-Path (Join-Path $liveProfile '.argus/db/mock.db'))) { throw 'Missing migrated Mock database' }
$installedData = Confirm-ArgusData 'live-current' $liveDb
$snapshot = Confirm-Snapshot $liveDb
$sourceData = Confirm-ArgusData 'live-backup' $snapshot
# Run the portable executable first on a v9 profile, then on the already
# upgraded installer profile to check that it does not create a second copy.
Open-ArgusProfile $portableProfile $portable -CheckDiagnostics
$portableData = Confirm-ArgusData 'live-current' $portableDb
$portableBackup = Confirm-ArgusData 'live-backup' (Confirm-Snapshot $portableDb)
Open-ArgusProfile $liveProfile $portable
$reopenedData = Confirm-ArgusData 'live-current' $liveDb
if ((Confirm-Snapshot $liveDb) -ne $snapshot) { throw 'Snapshot changed on reopen' }
$recoveredDb = Copy-ProfileFixture $snapshot $recoveredProfile
Open-ArgusProfile $recoveredProfile $portable
$recoveredData = Confirm-ArgusData 'live-current' $recoveredDb
$beforeRemove = @{}
foreach ($path in @($liveDb,$snapshot,$portableDb,$recoveredDb)) {
    $beforeRemove[$path] = (Get-FileHash $path).Hash
}
Invoke-ArgusInstaller (Join-Path $target 'unins000.exe') ''
if (Test-Path (Join-Path $target 'Argus.exe')) { throw 'Installed client still present' }
foreach ($path in $beforeRemove.Keys) {
    if ((Get-FileHash $path).Hash -ne $beforeRemove[$path]) { throw 'Uninstall modified live data' }
}
[ordered]@{
    version = $version
    fromVersion = '0.6.0.74'
    profilesPreserved = $true
    installed = $installedData
    portable = $portableData
    sharedProfile = $reopenedData
    restoredFromSnapshot = $recoveredData
    beforeUpgrade = $liveSeed
    snapshots = @($sourceData,$portableBackup)
} | ConvertTo-Json -Depth 4 | Set-Content -Encoding utf8 (Join-Path $evidence.FullName 'upgrade-live.json')
Write-Host 'Installed and portable clients verified with v9 records, shared reopen, snapshot recovery and uninstall.'
