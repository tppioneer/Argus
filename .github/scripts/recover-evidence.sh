#!/usr/bin/env bash
# Replay only the release step, only for the builds affected by gh api's PNG decoder.
set -euo pipefail
repo="repos/$GITHUB_REPOSITORY"
root=$PWD
failed=0
while read -r build run sha; do
    [[ -z "${TICKET_VERSION:-}" || "$TICKET_VERSION" == "$build" ]] || continue
    version="0.6.0.$build"
    if gh api "$repo/releases/tags/v$version" --silent 2>/dev/null; then continue; fi
    metadata=$(gh api "$repo/actions/runs/$run")
    jq -e --arg sha "$sha" '.event=="push" and .head_branch=="main" and .head_sha==$sha and .path==".github/workflows/contracts.yml"' <<<"$metadata" >/dev/null
    jobs=$(gh api "$repo/actions/runs/$run/jobs")
    if ! jq -e '([.jobs[]|select(.conclusion=="success")|.name]|sort)==(["Live conversation (Codex 0.172.0)","Live conversation (Codex 0.179.0)","adapters / opencode","main-flow"]|sort) and any(.jobs[]; .name=="Publish Windows pre-release" and .conclusion=="failure")' <<<"$jobs" >/dev/null; then
        echo "Waiting for validated Windows builds for $version. Skipping this pass."
        continue
    fi
    dir=$(mktemp -d "$root/.replay-XXXXXX")
    ln -s "$root/.github" "$dir/.github"
    ( cd "$dir"; VERSION="$version" GITHUB_SHA="$sha" GITHUB_RUN_ID="$run" bash .github/scripts/publish-preview.sh ) </dev/null || failed=1
done <<'BUILDS'
79 51067572687 a8e4e28878ae9abf5fdcbaf50f38a19a3aa2237f
80 51067942672 ec6d6de8b1a485a4de6594512d903dfeba00460e
81 51068193429 78e75fb4afe48a46bcb181c6f1c5bdd16995204b
82 51069526114 a482b80331533acff50e7decbb3050b63b3ecbca
83 51069841151 23cfa62218cb03dfcd248e0de9f839d6ea0ea4d3
84 51070032614 e03610698041706fbc5f60b944c669f78d7f31a0
85 51070275754 e4a7bf98e46d931b5ff88ed461629f2383d79620
86 51070515995 65702a0455c515c44a5466be609453b47218ef57
BUILDS
exit "$failed"
