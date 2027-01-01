param([Parameter(Mandatory)][string]$PairFile)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Security
$protected = [IO.File]::ReadAllBytes($PairFile)
$raw = [Security.Cryptography.ProtectedData]::Unprotect($protected, $null, [Security.Cryptography.DataProtectionScope]::CurrentUser)
$pair = [Text.Encoding]::UTF8.GetString($raw) | ConvertFrom-Json
if ($pair.Endpoint -notmatch '^http://127\.0\.0\.1:[0-9]+/events$') { throw 'Invalid local receiver' }
$event = @{eventId='m1';revision='1';type='mention';actor='demo';threadId='dev/1';resource='im/dev/1';summary='Please review the latest update.'}
Invoke-RestMethod -Method Post -Uri $pair.Endpoint -MaximumRedirection 0 -ContentType 'application/json' -Headers @{Authorization="Bearer $($pair.Token)"} -Body ($event | ConvertTo-Json -Compress)
