[CmdletBinding()]
param(
    [string]$Exe = (Join-Path $PSScriptRoot '../../build/windows/Argus.exe'),
    [ValidateRange(5, 180)][int]$TimeoutSeconds = 35
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
if ($env:OS -ne 'Windows_NT' -or -not [Environment]::UserInteractive) {
    throw 'Run this check in an interactive Windows desktop session.'
}
$binary = (Resolve-Path -LiteralPath $Exe).Path
$app = Start-Process -FilePath $binary -PassThru
try {
    $deadline = [DateTime]::UtcNow.AddSeconds($TimeoutSeconds)
    $ready = $false
    do {
        Start-Sleep -Milliseconds 400
        $app.Refresh()
        if ($app.HasExited) {
            throw "Argus exited before startup completed (exit $($app.ExitCode))."
        }
        if ($app.MainWindowHandle -eq [IntPtr]::Zero -or -not $app.Responding) {
            continue
        }
        $filter = "Name='msedgewebview2.exe' AND ParentProcessId=$($app.Id)"
        $browser = Get-CimInstance -ClassName Win32_Process -Filter $filter |
            Select-Object -First 1
        if ($null -ne $browser) {
            $ready = $true
            break
        }
    } while ([DateTime]::UtcNow -lt $deadline)
    if (-not $ready) {
        throw 'No responsive window with its own WebView2 process. Check the runtime and close existing Argus windows before retrying.'
    }
    Start-Sleep -Seconds 2
    $app.Refresh()
    if ($app.HasExited -or -not $app.Responding -or $app.MainWindowHandle -eq [IntPtr]::Zero) {
        throw 'Argus did not remain responsive.'
    }
    Write-Host "Window responsive (Argus PID $($app.Id), WebView2 PID $($browser.ProcessId))."
} finally {
    # Only send a normal close request to the instance created above.
    $app.Refresh()
    if (-not $app.HasExited) {
        if (-not $app.CloseMainWindow() -or -not $app.WaitForExit(8000)) {
            throw "Close the remaining test instance manually (Argus PID $($app.Id))."
        }
    }
}
Write-Host 'Windows startup and close check passed. Verify page rendering separately.'
