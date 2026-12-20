if (!('ArgusReading' -as [type])) {
    Add-Type -TypeDefinition (Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'Reading.cs'))
}
function Get-ArgusSample([string] $TemporaryHome) {
    $db = Join-Path $TemporaryHome '.argus/db/argus.db'
    $sessions = 0
    $queued = 0
    $messages = 0
    $matchesSample = $false
    foreach ($row in [ArgusReading]::Rows($db)) {
        $item = ConvertFrom-Json -InputObject $row.Substring(1)
        if ($row[0] -eq 's') {
            $sessions++
            if ($item.queue) { $queued += $item.queue.Count }
        } elseif ($item.role -eq 'user') {
            $messages++
            $matchesSample = $item.text -ceq "登录`n检查账号关联"
        }
    }
    [ordered]@{
        sessions = $sessions
        messages = $messages
        queued = $queued
        matchesTwoLines = ($messages -eq 1 -and $matchesSample)
    }
}
