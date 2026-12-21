#Requires -Version 5.1
param([switch] $Smoke)
$ErrorActionPreference = 'Stop'
if ($env:OS -ne 'Windows_NT' -or ![Environment]::Is64BitProcess) { throw 'Requires Windows x64 PowerShell' }
if ($Smoke -and $env:GITHUB_ACTIONS -ne 'true') { throw 'Smoke mode is only for Windows CI' }
$exe = Join-Path $PSScriptRoot 'Argus.exe'
$hash = (Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash
$manifest = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'client.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$version = (Get-Item -LiteralPath $exe).VersionInfo.ProductVersion
if ($hash -ne $manifest.exeSha256 -or !$version -or $version -ne $manifest.version) {
    throw '主程序与验收包不匹配。请核对 ZIP 校验值后重新解压到独立目录。'
}
Write-Host "Argus $version · Windows x64"
if (Get-Process -Name Argus -ErrorAction SilentlyContinue) { throw '请先退出已打开的 Argus。' }
if (!('ArgusWindow' -as [type])) {
    Add-Type -TypeDefinition (Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'Window.cs'))
}
. (Join-Path $PSScriptRoot 'Reading.ps1')
$temporary = Join-Path ([IO.Path]::GetTempPath()) ('ArgusDevice-' + [guid]::NewGuid())
$roaming = [IO.Directory]::CreateDirectory((Join-Path $temporary 'Roaming'))
$result = Join-Path $temporary 'result.json'
$report = [ordered]@{
    source = $(if ($Smoke) { 'ci-startup' } else { 'operator' })
    client = $version
    portableSha256 = $manifest.portableSha256
    sha256 = $hash
    startedUtc = [DateTime]::UtcNow.ToString('o')
    input = [ordered]@{}
    measurements = @()
    crossMonitor = 'unobserved'
}
function Save-ArgusReport {
    $report | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $result -Encoding UTF8
}
function Read-Observation([string] $Question) {
    switch (Read-Host "$Question [Y 是 / N 否 / 回车跳过]") {
        'Y' { return 'yes' }
        'N' { return 'no' }
        default { return 'unobserved' }
    }
}
function Measure-Scene([string] $Scene, [string] $Hint) {
    do {
        if (!$Smoke) {
            $action = Read-Host "$Hint  将非最大化的 Argus 放在目标屏幕，回车测量或输入 S 跳过"
            if ($action -eq 'S') { return }
        }
        if ($app.HasExited) { throw '本次测量的窗口已经关闭。' }
        # Always measure the large client. The two additional sizes apply at 96 DPI.
        foreach ($width in 1340,1280,1000) {
            $height = @{1340=836;1280=720;1000=600}[$width]
            $sample = [ArgusWindow]::Resize($app.Id,$width,$height)
            $scale = $sample.dpi / 96.0
            $exact = $sample.supported -and $sample.fits -and
                $sample.physical[0] -eq [Math]::Round($width*$scale) -and
                $sample.physical[1] -eq [Math]::Round($height*$scale)
            $entry = [ordered]@{
                scene = $Scene
                logical = @($width,$height)
                native = $sample
                exact = $exact
                observed = 'unobserved'
            }
            Write-Host "$Scene  $width x $height  DPI $($sample.dpi)  实际像素 $($sample.physical -join ' x ')  尺寸符合 $exact"
            if ($exact -and !$Smoke) {
                $entry.observed = Read-Observation '切回 Argus，检查模拟标识、当前页主要控件是否可见且鼠标可命中。均正常吗？'
            }
            $report.measurements += $entry
            Save-ArgusReport
            if ($sample.dpi -ne 96) { break }
        }
    } while (!$Smoke -and (Read-Observation '是否把同一页面移到其他屏幕继续测量？') -eq 'yes')
}
$launch = New-Object System.Diagnostics.ProcessStartInfo
$launch.FileName = $exe
$launch.WorkingDirectory = $PSScriptRoot
$launch.UseShellExecute = $false
$launch.EnvironmentVariables['USERPROFILE'] = $temporary
$launch.EnvironmentVariables['APPDATA'] = $roaming.FullName
$app = [Diagnostics.Process]::Start($launch)
Write-Host "本次记录保存在 $result 。只分享经核对的 result.json，请勿分享临时目录。"
try {
    for ($i = 0; $i -lt 120; $i++) {
        $app.Refresh()
        if ($app.HasExited) { throw 'Argus 未能启动。' }
        if ($app.MainWindowHandle -ne 0 -and (Test-Path -LiteralPath (Join-Path $temporary '.argus/db/argus.db'))) { break }
        Start-Sleep -Milliseconds 250
    }
    Start-Sleep -Seconds 2
    $report.input.initial = Get-ArgusSample $temporary
    Save-ArgusReport
    if ($Smoke) {
        Measure-Scene 'startup' ''
        if ($report.input.initial.sessions -ne 0 -or !($report.measurements | Where-Object { $_.exact })) {
            throw 'No measured device startup'
        }
        if (!$app.CloseMainWindow() -or !$app.WaitForExit(15000) -or $app.ExitCode -ne 0) { throw 'Unexpected client exit' }
        Write-Output ($report | ConvertTo-Json -Depth 8 -Compress)
        Copy-Item -LiteralPath $result -Destination (Join-Path $PSScriptRoot 'startup.json')
        return
    }
    Measure-Scene 'project' '连接模拟 Codex，打开 Orbit Web，停在项目页，检查新建会话。'
    Write-Host '新建单个 Agent 会话，用微软拼音输入“登录”，留取候选窗口局部图。尝试回车选词，停在草稿并等待两秒。'
    Write-Host '若回车只提交拼音字母，或使用空格或数字选词，请按 N。如没有发送消息，继续前将草稿改为“登录”。'
    $report.input.candidate = Read-Observation '是否亲自用微软拼音回车选词且未发送？'
    $report.input.afterCandidate = Get-ArgusSample $temporary
    Save-ArgusReport
    Write-Host '回到输入框，Shift + Enter 换行，输入“检查账号关联”。按住 Enter 再释放，等提问出现，先不要回答。'
    $report.input.heldEnter = Read-Observation '是否使用实体键盘完成换行和长按发送？'
    $report.input.afterSend = Get-ArgusSample $temporary
    Write-Host ($report.input | ConvertTo-Json)
    Save-ArgusReport
    Measure-Scene 'conversation' '停在提问卡，检查选项、确认和输入框。'
    Measure-Scene 'inbox' '进入待处理，选择该提问，检查返回和确认。'
    Measure-Scene 'approval' '回到会话，选择并确认答案，等待分析完成，生成分析报告，检查审批、拒绝及输入框。'
    $report.crossMonitor = Read-Observation '是否在不同倍率显示器间移动了同一窗口并确认控件仍可命中？'
    Save-ArgusReport
    Write-Host "记录已保存到 $result 。请正常退出测试窗口。"
} finally {
    if ($Smoke -and !$app.HasExited) { [void]$app.CloseMainWindow() }
    $app.Dispose()
}
