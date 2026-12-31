package live

import (
	"encoding/json"
	"fmt"
	"slices"
	"strings"
)

// A report is accepted only from a completed native command item, never
// from model text. Support one unambiguous, project-wide scope initially.
type testReport struct {
	Passed, Failed, Skipped int
	Command                 string
}

func goTestReport(n nativeItem) *testReport {
	if n.Type != "commandExecution" || n.Status != "completed" || n.ExitCode == nil || *n.ExitCode != 0 || len(n.AggregatedOutput) > 2<<20 {
		return nil
	}
	cmd := strings.TrimSpace(n.Command)
	for _, prefix := range []string{"/bin/bash -lc ", "/bin/sh -c ", "/bin/zsh -lc ", "powershell.exe -Command ", "pwsh.exe -Command "} {
		if tail, ok := strings.CutPrefix(cmd, prefix); ok {
			cmd = strings.Trim(tail, "'\"")
			break
		}
	}
	if cmd != "go test -json ./..." {
		return nil
	}
	report := testReport{Command: cmd}
	packages := map[string]bool{}
	for _, line := range strings.Split(strings.TrimSpace(n.AggregatedOutput), "\n") {
		var event struct{ Action, Package, Test string }
		if json.Unmarshal([]byte(line), &event) != nil || event.Package == "" {
			return nil
		}
		if event.Action == "fail" {
			return nil
		}
		if event.Test == "" {
			switch event.Action {
			case "start":
				packages[event.Package] = false
			case "pass", "skip":
				packages[event.Package] = true
			}
			continue
		}
		if _, known := packages[event.Package]; !known {
			return nil
		}
		if strings.Contains(event.Test, "/") {
			continue
		}
		switch event.Action {
		case "pass":
			report.Passed++
		case "skip":
			report.Skipped++
		}
	}
	for _, finished := range packages {
		if !finished {
			return nil
		}
	}
	if report.Passed == 0 {
		return nil
	}
	return &report
}

// Match the confirmed follow-up, native turn and exact check in the
// preceding user request. Never transfer a count across executions.
func (a *session) assistantCheck(r ExecutionResult) string {
	if r.ExecutionID == "" || r.SessionID != a.ID || r.ProjectID != a.ProjectID || r.Thread != a.Thread {
		return ""
	}
	if r.Check == "passed" && r.Exit != nil && *r.Exit == 0 && r.ChangeID != "" && r.Version > 0 {
		for _, x := range a.Changes {
			if x.ExecutionID == r.ExecutionID && x.CommandID == r.ChangeID && x.Version == r.Version && x.Tests != nil {
				full := x.Tests.Full
				if full.Complete && full.Exit == 0 && len(full.Failed) == 0 && full.Passed > 0 {
					return fmt.Sprintf("验证通过 · %d 项通过，0 项失败", full.Passed)
				}
			}
		}
		return "验证通过"
	}
	if r.Outcome != "completed" || a.Installation.Agent != "codex" {
		return ""
	}
	var report *testReport
	follow := false
	for i := len(a.Items) - 1; i >= 0; i-- {
		it := a.Items[i]
		if it.ExecutionID == r.ExecutionID {
			if it.Role == "tool" && it.TestReport != nil && it.State == "complete" && it.Native != "" && slices.Contains(r.Turns, it.Turn) && slices.Contains(r.Messages, it.ID) {
				if report != nil {
					return ""
				}
				report = it.TestReport
			}
			if it.Role == "user" && it.AssistantOrigin != "" {
				follow = true
			}
		} else if it.Role == "user" && it.ExecutionID != "" {
			if report == nil || !follow || !strings.Contains(it.Text, report.Command) {
				return ""
			}
			return fmt.Sprintf("验证通过 · %d 项通过，%d 项失败，%d 项跳过", report.Passed, report.Failed, report.Skipped)
		}
	}
	return ""
}
