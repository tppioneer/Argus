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
$archive = Join-Path $root '.baseline/releases/Argus-Windows-x64.zip'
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
    foreach ($file in @('Argus.exe','GO-NOTICES.txt','THIRD-PARTY-NOTICES.txt')) {
        if ((Get-FileHash (Join-Path $target $file)).Hash -ne (Get-FileHash (Join-Path $expected $file)).Hash) {
            throw "Unexpected file after installation: $file"
        }
    }
}
function Open-ArgusProfile([string]$profileDir) {
    $database = Join-Path $profileDir '.argus/db/argus.db'
    $previousProfile = $env:USERPROFILE
    try {
        $env:USERPROFILE = $profileDir
        $process = Start-Process (Join-Path $target 'Argus.exe') -WorkingDirectory $target -PassThru
        for ($i = 0; $i -lt 120; $i++) {
            $process.Refresh()
            if ($process.HasExited) { throw 'Installed client exited during startup' }
            if ($process.MainWindowHandle -ne 0 -and (Test-Path $database)) { break }
            Start-Sleep -Milliseconds 250
        }
        Start-Sleep -Seconds 2
        if (!$process.CloseMainWindow() -or !$process.WaitForExit(15000) -or $process.ExitCode -ne 0) {
            throw 'Installed client did not close normally'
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
$upgrade = Confirm-ArgusData 'upgrade' $database
$backups = @(Get-ChildItem -LiteralPath (Split-Path $database) -Filter 'argus-v2-*.db' -File)
if ($backups.Count -ne 1) { throw 'Expected one v2 migration snapshot' }
$backup = Confirm-ArgusData 'backup' $backups[0].FullName
$restoredProfile = Join-Path $stage.FullName 'Restored'
$restoredDir = New-Item -ItemType Directory -Path (Join-Path $restoredProfile '.argus/db') -Force
$restoredDb = Join-Path $restoredDir.FullName 'argus.db'
Copy-Item -LiteralPath $backups[0].FullName -Destination $restoredDb
Open-ArgusProfile $restoredProfile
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
