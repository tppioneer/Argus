#!/usr/bin/env bash
set -euo pipefail
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ && "$GITHUB_SHA" =~ ^[0-9a-f]{40}$ ]]
tag="v$VERSION"
repo="repos/$GITHUB_REPOSITORY"
title="Argus $VERSION · Windows 体验版"
existing=$(git ls-remote --refs origin "refs/tags/$tag")
[[ -z "$existing" || "${existing%%[[:space:]]*}" == "$GITHUB_SHA" ]]
echo "Verifying $tag against run $GITHUB_RUN_ID at $GITHUB_SHA"
gh run download "$GITHUB_RUN_ID" -R "$GITHUB_REPOSITORY" -n Argus-Preview -D preview
cd preview
files=(Argus-Setup-Windows-x64.exe Argus-Windows-x64.zip Argus-Device-Check.zip)
if [[ $(cut -d' ' -f1 ticket.txt) == AGX-11 ]]; then
    files+=(Argus-ACP-Diagnostics-Windows-x64.zip)
fi
sha256sum "${files[@]}" > actual.txt
diff -u <(tr -d '\r' < SHA256SUMS.txt) actual.txt
files+=(SHA256SUMS.txt)
source ../.github/scripts/ui-evidence.sh

# Draft releases are visible to this job via the authenticated list endpoint.
releases=$(gh api --paginate "$repo/releases?per_page=100" | jq -sc --arg tag "$tag" 'add | map(select(.tag_name == $tag))')
[[ $(jq length <<<"$releases") -le 1 ]]
release=$(jq -c '.[0]' <<<"$releases")
if [[ "$release" == null ]]; then
    [[ -z "$existing" ]]
    {
        if [[ -f changes.md ]]; then
            tr -d '\r' < changes.md
            printf '\n## 安装与验证\n\n'
        else
            # Replays of old builds only carry the original ticket title.
            printf '## %s\n\n' "$(tr -d '\r' < ticket.txt)"
        fi
        echo 'Windows 10/11 x64，需要 WebView2 Runtime。请先退出旧版。程序未签名，首次运行可能出现「Windows 已保护你的电脑」；请先使用 SHA256SUMS.txt 核对文件，确认无误后点击「更多信息 → 仍要运行」，不要为此关闭系统防护。'
        echo
        echo "[MIT 许可证]($GITHUB_SERVER_URL/$GITHUB_REPOSITORY/blob/$GITHUB_SHA/LICENSE) · [Code signing policy 与隐私说明 · 未签名]($GITHUB_SERVER_URL/$GITHUB_REPOSITORY/blob/$GITHUB_SHA/docs/126-signing-preparation.md)"
        echo
        echo '- Argus-Setup-Windows-x64.exe　推荐普通用户：安装或覆盖升级（安装后从开始菜单启动不再提示）'
        echo '- Argus-Windows-x64.zip　免安装，解压到新目录运行 Argus.exe'
        echo '- Argus-Device-Check.zip　可选的现场验收工具'
        echo
        echo "[安装和恢复]($GITHUB_SERVER_URL/$GITHUB_REPOSITORY/blob/$GITHUB_SHA/docs/21-windows-release.md) · [Windows 验收]($GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID)"
        if [[ -f changes.md ]]; then
            printf '\n[交付工单 · %s](%s/%s/commit/%s)\n' "$(tr -d '\r' < ticket.txt)" "$GITHUB_SERVER_URL" "$GITHUB_REPOSITORY" "$GITHUB_SHA"
        fi
        if [[ $(cut -d' ' -f1 ticket.txt) == SYNC-07 ]]; then
            link="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/releases/download/$tag"
            echo "[从 Agent 同步项目 · 操作说明与覆盖范围]($GITHUB_SERVER_URL/$GITHUB_REPOSITORY/blob/$GITHUB_SHA/docs/127-project-subscriptions.md)"
            echo
            echo "Windows WebView2 · 独立 Codex 测试目录与回环模型"
            echo
            echo "[接入 Agent]($link/onboarding.png) · [选择项目]($link/sync-onboarding.png) · [从 Agent 同步]($link/sync-projects.png)"
            echo "![项目会话]($link/Windows.png)"
        fi
        if [[ $(cut -d' ' -f1 ticket.txt) == FIX-48 ]]; then
            echo "[本版修复与验证记录]($GITHUB_SERVER_URL/$GITHUB_REPOSITORY/blob/$GITHUB_SHA/docs/125-project-sync.md)"
        fi
        if [[ "${scene:-}" == bot-scope ]]; then
            link="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/releases/download/$tag"
            echo "[Bot 能力与十单联验记录]($GITHUB_SERVER_URL/$GITHUB_REPOSITORY/blob/$GITHUB_SHA/docs/136-bot-delivery.md)"
            echo
            echo "Windows WebView2 运行图使用独立样本目录与本机受控模型。演示五项派发和回执，企业 MR 仍需现场验收。"
            echo
            echo "[核对目标]($link/Windows.png) · [业务决定]($link/bot-question.png) · [并发执行]($link/bot-waiting.png) · [自动汇总]($link/bot-summary.png) · [核对交付]($link/bot-modifications.png)"
            echo
            echo "![核对本次授权]($link/bot-scope-dark.png)"
        fi
        if [[ "${scene:-}" == bot-markdown ]]; then
            link="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/releases/download/$tag"
            echo "[Bot Markdown 设计与验收]($GITHUB_SERVER_URL/$GITHUB_REPOSITORY/blob/$GITHUB_SHA/docs/124-bot-markdown.md)"
            echo
            echo "![Bot 对话]($link/Windows.png)"
            echo "![主控总结]($link/bot-selected-text.png)"
        fi
        if [[ "${scene:-}" == bot-selected-text ]]; then
            link="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/releases/download/$tag"
            echo "[五选三派发与分析回执核对]($GITHUB_SERVER_URL/$GITHUB_REPOSITORY/blob/$GITHUB_SHA/docs/123-bot-analysis.md)"
            echo
            echo "![三项独立分析]($link/Windows.png)"
            echo "![一项分析待核对]($link/bot-selected-review.png)"
        fi
        if [[ "${scene:-}" == concurrency ]]; then
            link="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/releases/download/$tag"
            echo "[全局菜单设计准则]($GITHUB_SERVER_URL/$GITHUB_REPOSITORY/blob/$GITHUB_SHA/docs/04-frontend.md#menu-guidelines) · [Windows 验收说明]($GITHUB_SERVER_URL/$GITHUB_REPOSITORY/blob/$GITHUB_SHA/docs/122-global-menus.md)"
            echo
            echo "![我的 Bot 更多操作]($link/bot-actions.png)"
            echo "![并发选择]($link/Windows.png)"
        fi
        if [[ -f Comparison.png ]]; then
            link="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/releases/download/$tag"
            echo
            if [[ -f Argus-UI-Review.zip ]]; then
                echo "[十个场景的本机、Mock 与原型对照包]($link/Argus-UI-Review.zip)"
                echo
            fi
            echo "[Windows 运行截图]($link/Windows.png) · [原型 $ref]($GITHUB_SERVER_URL/$GITHUB_REPOSITORY/blob/$baseline/$reference)"
            echo
            echo "左为原型，右为 Windows WebView2。使用独立测试目录和回环模型，数据和窗口尺寸有差异。"
            if [[ -n "${CAPTURE_RUN:-}" ]]; then
                echo "[双版本 Windows 会话复验]($GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$CAPTURE_RUN) · 仅修正窄窗口详情选择器，客户端仍取自原工单。"
                echo
            fi
            echo "![界面对照]($link/Comparison.png)"
        fi
    } > notes.md
    echo "Creating pre-release draft for $tag"
    release=$(gh api "$repo/releases" -f tag_name="$tag" -f target_commitish="$GITHUB_SHA" \
        -f name="$title" -F draft=true -F prerelease=true -f make_latest=false -F body=@notes.md)
fi
jq -e --arg source "$GITHUB_SHA" --arg title "$title" \
    '.prerelease and .target_commitish == $source and .name == $title' <<<"$release" >/dev/null
id=$(jq -r .id <<<"$release")
if [[ $(jq -r .draft <<<"$release") == true ]]; then
    # Retry interrupted drafts only. Never overwrite or delete an existing asset.
    for file in "${files[@]}"; do
        if ! jq -e --arg file "$file" 'any(.assets[]; .name == $file)' <<<"$release" >/dev/null; then
            echo "Uploading $file"
            gh release upload "$tag" "$file" -R "$GITHUB_REPOSITORY"
        fi
    done
fi
assets=$(gh api "$repo/releases/$id/assets")
[[ $(jq length <<<"$assets") == ${#files[@]} ]]
for file in "${files[@]}"; do
    digest="sha256:$(sha256sum "$file" | cut -d' ' -f1)"
    jq -e --arg file "$file" --arg digest "$digest" \
        'any(.[]; .name == $file and .state == "uploaded" and .digest == $digest)' <<<"$assets" >/dev/null
done
if [[ $(jq -r .draft <<<"$release") == true ]]; then
    # The draft is already bound to this SHA. Only change its publication state.
    echo "Publishing verified pre-release $tag from draft $id"
    gh api --method PATCH "$repo/releases/$id" -F draft=false -F prerelease=true -f make_latest=false --silent
fi
gh api "$repo/git/ref/tags/$tag" | jq -e --arg source "$GITHUB_SHA" '.object.sha == $source' >/dev/null
gh api "$repo/releases/tags/$tag" | jq -er 'select(.prerelease and (.draft | not)) | .html_url' >> "$GITHUB_STEP_SUMMARY"
