#!/usr/bin/env bash
set -euo pipefail
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ && "$SOURCE" =~ ^[0-9a-f]{40}$ ]]
tag="v$VERSION"
repo="repos/$GITHUB_REPOSITORY"
title="Argus $VERSION · Windows 体验版"
if [[ "$VERSION" == 0.6.0.76 ]]; then
    [[ "$SOURCE" == 31ef477f8d08eade2344b95fbde779a4bc3e31e8 ]]
else
    [[ "$SOURCE" == "$GITHUB_SHA" ]]
fi
existing=$(git ls-remote --refs origin "refs/tags/$tag")
[[ -z "$existing" || "${existing%%[[:space:]]*}" == "$SOURCE" ]]
gh run download "$GITHUB_RUN_ID" -R "$GITHUB_REPOSITORY" -n Argus-Preview -D preview
cd preview
files=(Argus-Setup-Windows-x64.exe Argus-Windows-x64.zip Argus-Device-Check.zip)
sha256sum "${files[@]}" > actual.txt
diff -u <(tr -d '\r' < SHA256SUMS.txt) actual.txt
files+=(SHA256SUMS.txt)

# Draft releases are visible to this job via the authenticated list endpoint.
releases=$(gh api --paginate "$repo/releases?per_page=100" | jq -sc --arg tag "$tag" 'add | map(select(.tag_name == $tag))')
[[ $(jq length <<<"$releases") -le 1 ]]
release=$(jq -c '.[0]' <<<"$releases")
if [[ "$release" == null ]]; then
    [[ -z "$existing" ]]
    {
        printf '## %s\n\n' "$(cat ticket.txt)"
        echo 'Windows 10/11 x64，需要 WebView2 Runtime。请先退出旧版。程序未签名，请使用 SHA256SUMS.txt 核对文件。'
        echo
        echo '- Argus-Setup-Windows-x64.exe　安装或覆盖升级'
        echo '- Argus-Windows-x64.zip　免安装，解压到新目录运行 Argus.exe'
        echo '- Argus-Device-Check.zip　可选的现场验收工具'
        echo
        echo "[安装和恢复]($GITHUB_SERVER_URL/$GITHUB_REPOSITORY/blob/$SOURCE/docs/21-windows-release.md) · [Windows 验收]($GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID)"
    } > notes.md
    release=$(gh api "$repo/releases" -f tag_name="$tag" -f target_commitish="$SOURCE" \
        -f name="$title" -F draft=true -F prerelease=true -f make_latest=false -F body=@notes.md)
fi
jq -e --arg source "$SOURCE" --arg title "$title" \
    '.prerelease and .target_commitish == $source and .name == $title' <<<"$release" >/dev/null
id=$(jq -r .id <<<"$release")
if [[ $(jq -r .draft <<<"$release") == true ]]; then
    # Retry interrupted drafts only. Never overwrite or delete an existing asset.
    for file in "${files[@]}"; do
        if ! jq -e --arg file "$file" 'any(.assets[]; .name == $file)' <<<"$release" >/dev/null; then
            gh release upload "$tag" "$file" -R "$GITHUB_REPOSITORY"
        fi
    done
fi
assets=$(gh api "$repo/releases/$id/assets")
[[ $(jq length <<<"$assets") == 4 ]]
for file in "${files[@]}"; do
    digest="sha256:$(sha256sum "$file" | cut -d' ' -f1)"
    jq -e --arg file "$file" --arg digest "$digest" \
        'any(.[]; .name == $file and .state == "uploaded" and .digest == $digest)' <<<"$assets" >/dev/null
done
if [[ $(jq -r .draft <<<"$release") == true ]]; then
    gh api --method PATCH "$repo/releases/$id" -F draft=false -F prerelease=true -f make_latest=false -f target_commitish="$SOURCE" --silent
fi
gh api "$repo/git/ref/tags/$tag" | jq -e --arg source "$SOURCE" '.object.sha == $source' >/dev/null
gh api "$repo/releases/tags/$tag" | jq -er 'select(.prerelease and (.draft | not)) | .html_url' >> "$GITHUB_STEP_SUMMARY"
