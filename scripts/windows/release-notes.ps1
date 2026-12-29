#Requires -Version 7
param([Parameter(Mandatory)][ValidatePattern('^\d+\.\d+\.\d+\.\d+$')][string]$Version)

$ErrorActionPreference = 'Stop'
$root = Join-Path $PSScriptRoot '../../docs/release-notes'
$path = Join-Path $root "$Version.md"
if (!(Test-Path -LiteralPath $path -PathType Leaf)) {
    throw "请按 docs/104-github-releases.md 编写 docs/release-notes/$Version.md"
}
$product = (Get-Content -LiteralPath (Join-Path $root 'product.md') -Raw -Encoding utf8).Trim()
$changes = (Get-Content -LiteralPath $path -Raw -Encoding utf8).Trim()
$sections = $changes -split '(?m)^## '
if ($sections.Count -ne 3 -or $sections[0] -ne '') {
    throw "$path 应依次包含「本版新增功能」和「本版修复范围」两个二级标题。"
}
$headings = @('本版新增功能', '本版修复范围')
for ($i = 0; $i -lt $headings.Count; $i++) {
    $heading = $headings[$i]
    $section = $sections[$i + 1]
    if (($section -split '\r?\n', 2)[0].Trim() -ne $heading -or $section -notmatch '(?m)^- +\S') {
        throw "$path 的「$heading」需要用 Markdown 列表说明本版变化。"
    }
}
"$product`n`n$changes" -replace "`r`n", "`n"
