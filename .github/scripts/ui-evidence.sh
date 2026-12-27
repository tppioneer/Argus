# Sourced from preview/, after the Windows artifact checks.
case "$(cut -d' ' -f1 ticket.txt)" in
    BT-12|BT-12.1) scene=bot-scope ;;
    SYNC-07) scene=project-page ;;
    AG-14) ref=02-connect; scene=onboarding ;;
    AG-15) ref=P02-codex; scene=agent-detail ;;
    AG-16) ref=04-center; scene=agent-access ;;
    AG-17) ref=18-pool; scene=agent-pool ;;
    FIX-35) scene=concurrency ;;
    FIX-36|FIX-48) scene=bot-selected-text ;;
    FIX-13) ref=08-new-project; scene=new-project ;;
    FIX-12) ref=09-session; scene=attachments ;;
    FIX-14) ref=09-session; scene=direct ;;
    FIX-15) ref=14-select; scene=model-menu ;;
    FIX-16) ref=10-sessions; scene=native-status ;;
    FIX-17) ref=02A-import-history; scene=imported ;;
    FIX-18) ref=64-space-list; scene=sync-archive ;;
    FIX-19) ref=10-sessions; scene=pinned ;;
    BV5-01) ref=01; scene=bot-create ;;
    BV5-02) ref=02; scene=bot-home ;;
    BV5-03) ref=04; scene=bot-proposal ;;
    BV5-04) ref=23; scene=bot-receipt ;;
    BV5-05) ref=12; scene=bot-question ;;
    BV5-06) ref=16; scene=bot-summary ;;
    BV5-07) ref=17; scene=bot-modifications ;;
    BV5-08) ref=24; scene=bot-reopen ;;
    BV5-09) ref=03; scene=bot-stream ;;
    BV5-10) ref=03; scene=bot-stream ;;
    BV5-11) ref=04; scene=bot-proposal ;;
    BV5-12) ref=23; scene=bot-text-dispatch ;;
    BV5-13) ref=12; scene=bot-follow ;;
    BV5-14) ref=23; scene=bot-waiting ;;
    BV5-15) ref=16; scene=bot-summary ;;
    BV5-16) ref=16; scene=bot-selected-text ;;
    BV5-17) scene=bot-markdown ;;
    UI-RE-01) ref=09-session; scene=start ;;
    UI-RE-02) ref=02-connect; scene=onboarding ;;
    UI-RE-03) ref=07A-project; scene=project-page ;;
    UI-RE-04) ref=09-session; scene=start ;;
    UI-RE-05) ref=C01-reply; scene=rich ;;
    UI-RE-06) ref=22-inbox; scene=inbox ;;
    UI-RE-07) ref=C20-source-review; scene=code ;;
    UI-RE-08) ref=H02E-prompt; scene=git-preview ;;
    UI-RE-09) ref=39-relay-home; scene=bot-home ;;
    UI-RE-10) ref=64-space-list; scene=archive ;;
    *) return 0 ;;
esac
baseline=abe1d6dc958806c1889facd8651ba93fe02df9d7
gh run download "${CAPTURE_RUN:-$GITHUB_RUN_ID}" -R "$GITHUB_REPOSITORY" -n Argus-Codex-conversation-0.179.0 -D capture
cp "capture/codex-$scene.png" Windows.png
if [[ $(cut -d' ' -f1 ticket.txt) == SYNC-07 ]]; then
    files+=(Windows.png)
    for name in onboarding sync-onboarding sync-projects; do
        cp "capture/codex-$name.png" "$name.png"
        files+=("$name.png")
    done
    return 0
fi
if [[ "$scene" == bot-scope ]]; then
    files+=(Windows.png)
    for step in scope question waiting summary modifications; do
        for suffix in '' -dark; do
            name="bot-$step$suffix"
            [[ "$name" == bot-scope ]] && continue
            cp "capture/codex-$name.png" "$name.png"
            files+=("$name.png")
        done
    done
    return 0
fi
if [[ "$scene" == bot-markdown ]]; then
    files+=(Windows.png)
    for capture_name in bot-markdown-code bot-selected-text bot-stream; do
        cp "capture/codex-$capture_name.png" "$capture_name.png"
        files+=("$capture_name.png")
    done
    return 0
fi
if [[ "$scene" == bot-selected-text ]]; then
    files+=(Windows.png)
    if [[ $(cut -d' ' -f1 ticket.txt) == FIX-48 ]]; then
        for capture_name in bot-delete project-page sync-archive concurrency before-resume; do
            cp "capture/codex-$capture_name.png" "$capture_name.png"
            files+=("$capture_name.png")
        done
    fi
    for capture_name in bot-selected-review analysis-preview; do
        cp "capture/codex-$capture_name.png" "$capture_name.png"
        files+=("$capture_name.png")
    done
    return 0
fi
if [[ "$scene" == concurrency ]]; then
    files+=(Windows.png)
    for menu in bot-actions bot-actions-empty general model-menu scope-menu side-menu; do
        cp "capture/codex-$menu.png" "$menu.png"
        files+=("$menu.png")
    done
    return 0
fi
if [[ $(cut -d' ' -f1 ticket.txt) == BV5-* ]]; then
    baseline=$GITHUB_SHA
    reference="docs/evidence/bot-v5/$ref.png"
    cp "../$reference" prototype.png
else
    reference="design/screenshots/$ref.png"
    curl -fsSL --retry 3 "https://raw.githubusercontent.com/$GITHUB_REPOSITORY/$baseline/$reference" -o prototype.png
fi
GO111MODULE=off GOTOOLCHAIN=local go run ../.github/scripts/compare.go prototype.png Windows.png Comparison.png
files+=(Windows.png Comparison.png)
if [[ "$(cut -d' ' -f1 ticket.txt)" == UI-RE-10 ]]; then
    source ../.github/scripts/ui-review.sh
fi
if [[ "$scene" == agent-access || "$scene" == agent-pool ]]; then
    for pair in 'agent-access 04-center' 'onboarding 02-connect' 'agent-detail P02-codex' 'agent-catalog 12-models' 'agent-add 13-models-add'; do
        read -r screen shot <<< "$pair"
        cp "capture/codex-$screen.png" "$screen-Windows.png"
        curl -fsSL --retry 3 "https://raw.githubusercontent.com/$GITHUB_REPOSITORY/$baseline/design/screenshots/$shot.png" -o "$shot.png"
        GO111MODULE=off GOTOOLCHAIN=local go run ../.github/scripts/compare.go "$shot.png" "$screen-Windows.png" "$screen-Comparison.png"
        files+=("$screen-Windows.png" "$screen-Comparison.png")
    done
fi
if [[ "$scene" == attachments ]]; then
    cp capture/codex-side-menu.png Sessions-Windows.png
    curl -fsSL --retry 3 "https://raw.githubusercontent.com/$GITHUB_REPOSITORY/$baseline/design/screenshots/10-sessions.png" -o sessions.png
    GO111MODULE=off GOTOOLCHAIN=local go run ../.github/scripts/compare.go sessions.png Sessions-Windows.png Sessions-Comparison.png
    files+=(Sessions-Windows.png Sessions-Comparison.png)
fi
