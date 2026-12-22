# Sourced from preview/, after the Windows artifact checks.
case "$(cut -d' ' -f1 ticket.txt)" in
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
gh run download "$GITHUB_RUN_ID" -R "$GITHUB_REPOSITORY" -n Argus-Codex-conversation-0.179.0 -D capture
cp "capture/codex-$scene.png" Windows.png
gh api -H 'Accept: application/vnd.github.raw+json' "$repo/contents/design/screenshots/$ref.png?ref=$baseline" > prototype.png
GO111MODULE=off GOTOOLCHAIN=local go run ../.github/scripts/compare.go prototype.png Windows.png Comparison.png
files+=(Windows.png Comparison.png)
