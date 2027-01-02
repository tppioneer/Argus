# Read only the test host and WebView2 processes descended from it.
param([int]$HostId, [switch]$Minimise)
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:ARGUS_CHAT_SOAK -ne '1') { throw 'CI only' }
$hostApp = Get-Process -Id $HostId
if ($hostApp.ProcessName -ne 'Argus') { throw 'Missing capture host' }
if ($Minimise) {
    Add-Type @'
using System;
using System.Runtime.InteropServices;
public class SoakWindow {
    [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr hwnd, int command);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hwnd);
}
'@
    $handle = $hostApp.MainWindowHandle
    if (!$handle) { throw 'No desktop window' }
    try {
        [void][SoakWindow]::ShowWindowAsync($handle, 6)
        Start-Sleep -Seconds 2
        if (![SoakWindow]::IsIconic($handle)) { throw 'Did not minimise' }
        Start-Sleep -Seconds 60
    } finally {
        [void][SoakWindow]::ShowWindowAsync($handle, 9)
        Start-Sleep -Seconds 2
    }
    if ([SoakWindow]::IsIconic($handle)) { throw 'Did not restore' }
    return
}
$group = @{ $HostId = 'host' }
$web = @(Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" -Property ProcessId,ParentProcessId,CommandLine)
do {
    $prior = $group.Count
    foreach ($proc in $web) {
        if (!$group.ContainsKey([int]$proc.ParentProcessId)) { continue }
        $kind = if ($proc.CommandLine -match '--type=renderer') { 'renderer' }
            elseif ($proc.CommandLine -match '--type=gpu-process') { 'gpu' } else { 'browser' }
        $group[[int]$proc.ProcessId] = $kind
    }
} while ($group.Count -gt $prior)
$metrics = @{}
$renderers = @()
foreach ($key in $group.Keys) {
    $p = Get-Process -Id $key -ErrorAction SilentlyContinue
    if (!$p) { continue }
    $k = $group[$key]
    if ($k -eq 'renderer') { $renderers += "$key/$($p.StartTime.Ticks)" }
    $metrics[$k+'Count'] += 1
    $metrics[$k+'Private'] += $p.PrivateMemorySize64
    $metrics[$k+'Working'] += $p.WorkingSet64
    $metrics[$k+'CPU'] += $p.TotalProcessorTime.TotalMilliseconds
}
# Local comparison only. Never persist or log the process identifiers.
$metrics.rendererIdentity = ($renderers | Sort-Object) -join ','
$metrics | ConvertTo-Json -Compress
