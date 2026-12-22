# Run inside preview/ only for the consolidated desktop review.
gh run download "$GITHUB_RUN_ID" -R "$GITHUB_REPOSITORY" -n Argus-Windows-captures -D simulation
GO111MODULE=off GOTOOLCHAIN=local go build -o compare ../.github/scripts/compare.go
mkdir review
printf 'Argus Windows %s\nmain %s\nviewshot-v2 %s\n\nWindows 为本机工作区，使用官方 CLI 与回环模型。Mock 为独立演示数据。Comparison 左侧为原型，右侧为本机工作区。\n\n' "$VERSION" "$GITHUB_SHA" "$baseline" > review/README.txt
while read -r num prototype desktop mock; do
    path="review/UI-RE-$num"
    mkdir "$path"
    cp "simulation/$mock.png" "$path/Mock.png"
    cp "capture/codex-$desktop.png" "$path/Windows.png"
    curl -fsSL --retry 3 "https://raw.githubusercontent.com/$GITHUB_REPOSITORY/$baseline/design/screenshots/$prototype.png" -o "$path/Prototype.png"
    ./compare "$path/Prototype.png" "$path/Windows.png" "$path/Comparison.png"
    echo "$num   $prototype   codex-$desktop   $mock" >> review/README.txt
done <<'SCENES'
01 20-chat stream thread
02 02-connect onboarding connect
03 07A-project project-page project
04 09-session start draft
05 C01-reply rich finished
06 22-inbox inbox inbox
07 C20-source-review code origin-code
08 H02E-prompt git-preview submit-preview
09 39-relay-home bot-home bot-home
10 64-space-list archive cleanup-list
SCENES
# Normalize timestamps for safe replay of a partially uploaded draft.
(cd review && sha256sum UI-*/*.png > SHA256SUMS.txt && touch -t 200001010000 README.txt SHA256SUMS.txt UI-*/*.png &&
    zip -Xq ../Argus-UI-Review.zip README.txt SHA256SUMS.txt UI-*/*.png)
files+=(Argus-UI-Review.zip)
