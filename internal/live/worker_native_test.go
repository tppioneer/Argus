package live

import (
	"slices"
	"testing"

	"argus.local/desktop/internal/agent"
)

func TestWorkerNativeModes(t *testing.T) {
	for _, tc := range []struct{ id, regular, auto string }{
		{"codex", "", "full"}, {"opencode", "", ""}, {"opencode-acp", "", "auto"},
		{"dsh", "workspace-write", "danger-full-access"}, {"agy", "default", "yolo"}, {"zcode", "guarded", "yolo"},
	} {
		t.Run(tc.id, func(t *testing.T) {
			i := agent.Installation{Agent: tc.id, Version: "fixture", AccessModes: []string{tc.regular, tc.auto}, Features: agent.Features{Text: true, SessionAccess: tc.auto != ""}}
			c := workerCapabilities(i)
			if tc.id == "opencode" {
				if c.Restriction != "仅材料分析" {
					t.Fatal(c)
				}
				return
			}
			a := newSession()
			a.Installation = i
			a.WorkerWrite = true
			if !c.Write || a.workerMode() != tc.regular {
				t.Fatal(c, a.workerMode())
			}
			a.WorkerPolicy.Autonomous = true
			if !c.Autonomous || a.workerMode() != tc.auto {
				t.Fatal(c, a.workerMode())
			}
		})
	}
}

func TestWorkerNativeThreadAndReceipt(t *testing.T) {
	a := newSession()
	a.Installation = agent.Installation{Agent: "codex"}
	a.Directory = t.TempDir()
	a.WorkerAccess = uid()
	a.ExecutionID = uid()
	a.WorkerPolicy = ExecutionPolicy{MCP: "off"}
	servers := map[string]struct{}{"issues": {}}
	if params := a.threadCall(servers).params; params["sandbox"] != "read-only" || params["approvalPolicy"] != "never" {
		t.Fatal(params)
	}
	a.Thread = uid()
	a.WorkerWrite = true
	a.WorkerPolicy = ExecutionPolicy{Autonomous: true, MCP: "selected", Tools: []BotTool{{Server: "issues", Name: "details"}}}
	call := a.threadCall(servers)
	conf := call.params["config"].(object)["mcp_servers"].(object)["issues"].(object)
	if call.method != "thread/resume" || call.params["sandbox"] != "danger-full-access" || !slices.Equal(conf["enabled_tools"].([]string), []string{"details"}) {
		t.Fatal(call)
	}
	a.Access = &SessionAccess{Sandbox: "dangerFullAccess", Approval: "never"}
	exit := 0
	a.recordCommand(nativeItem{ID: uid(), Command: "python3 -m unittest && git diff --check", ExitCode: &exit})
	task := Task{ExecutionID: a.ExecutionID, ResultID: uid(), Mandate: &TaskMandate{ID: a.WorkerAccess}}
	task.reviewExecution(a)
	if task.Review.Validation != "passed" || task.Review.Pending != "observe" || task.Review.MCP != "MCP 限定工具" || task.Review.Effective != "dangerFullAccess / never" {
		t.Fatal(task.Review)
	}
}
