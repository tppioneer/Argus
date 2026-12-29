package live

import "testing"

func TestCodexNativeApproval(t *testing.T) {
	a := newSession()
	a.ID, a.ExecutionID, a.Thread, a.Turn, a.State = uid(), uid(), "thread", "turn", "running"
	a.Installation.Agent = "codex"
	a.Access = observedAccess("workspaceWrite", encode("on-request"))
	a.Directory = t.TempDir()
	request := frame{Method: "item/commandExecution/requestApproval", ID: encode(91), Params: encode(object{
		"threadId": a.Thread, "turnId": a.Turn, "itemId": "tool-1", "command": "gh issue list --state open --json number", "cwd": a.Directory, "reason": "读取工单",
		"availableDecisions": []string{"accept", "decline"},
	})}
	_, changed, why := a.receive(action{}, request)
	if !changed || why != "" || len(a.Decisions) != 1 {
		t.Fatal(why)
	}
	d := a.Decisions[0]
	if d.Access == nil || d.Access.Approval != "on-request" || d.Questions[0].Header != a.Directory+"\ngh issue list --state open --json number\n读取工单" {
		t.Fatal("command and policy history")
	}
	if ex := d.Questions[0].Execution; ex == nil || ex.Cwd != a.Directory || ex.Reason != "读取工单" || ex.Command != "gh issue list --state open --json number" {
		t.Fatal("command detail")
	}
	opts := d.Questions[0].Options
	if !d.Permission || d.State != "pending" || d.SessionID != a.ID || d.ExecutionID != a.ExecutionID || len(opts) != 2 || a.approvals[d.ID][opts[0].Label]["decision"] != "accept" {
		t.Fatal("approval routing")
	}
	d.State = "submitted"
	a.Decisions[0] = d
	a.receive(action{}, frame{Method: "serverRequest/resolved", Params: encode(object{"threadId": a.Thread, "requestId": 91})})
	if a.Decisions[0].State != "delivered" || len(a.approvals) != 0 {
		t.Fatal("native acknowledgement")
	}
}

func TestCodexMCPApproval(t *testing.T) {
	a := newSession()
	a.ID, a.ExecutionID, a.Thread, a.Turn, a.State = uid(), uid(), "thread", "turn", "running"
	req := frame{Method: codexMCPApproval, ID: encode(92), Params: encode(object{
		"threadId": a.Thread, "turnId": a.Turn, "mode": "form", "serverName": "public",
		"message": "Read public issues?", "requestedSchema": object{"type": "object", "properties": object{}},
		"_meta": object{"codex_approval_kind": "mcp_tool_call", "tool_name": "list_public_issues", "tool_params": object{"state": "open"}, "persist": []string{"session", "always"}},
	})}
	_, changed, why := a.receive(action{}, req)
	if !changed || why != "" || len(a.Decisions) != 1 {
		t.Fatal(why)
	}
	d := a.Decisions[0]
	reply := a.approvals[d.ID]["允许一次"]
	if !d.Permission || d.State != "pending" || len(d.Questions[0].Options) != 5 || reply["action"] != "accept" || reply["_meta"] != nil {
		t.Fatal("single-use MCP approval")
	}
}

// Follow one fixed-model Codex turn through the same notification path as stdio.
func TestConversationProgress(t *testing.T) {
	a := newSession()
	a.ID, a.Thread, a.Model = uid(), "thread", "gpt-5.4"
	a.Installation.Agent = "codex"
	a.Installation.Features.Effort = true
	a.Installation.Reasoning = map[string][]string{a.Model: {"medium", "high"}}
	cmd := a.start(Item{ID: uid(), Role: "user", Text: "检查分页参数", EffortModel: a.Model, Effort: "high"})
	if cmd.params["effort"] != "high" || a.startedAt == 0 {
		t.Fatal("turn effort")
	}
	for _, e := range []frame{
		{Method: "turn/started", Params: encode(object{"threadId": a.Thread, "turn": object{"id": "turn"}})},
		{Method: "turn/plan/updated", Params: encode(object{"threadId": a.Thread, "turnId": "turn", "plan": []object{{"step": "读取参数", "status": "inProgress"}}})},
		{Method: "thread/tokenUsage/updated", Params: encode(object{"threadId": a.Thread, "turnId": "turn", "tokenUsage": object{"last": object{"totalTokens": 1800}, "modelContextWindow": 10000}})},
	} {
		if _, changed, why := a.receive(action{}, e); !changed || why != "" {
			t.Fatal(e.Method, why)
		}
	}
	if len(a.steps) != 1 || a.steps[0].Step != "读取参数" || a.usage == nil || a.usage.Used != 1800 || a.usage.Capacity != 10000 {
		t.Fatal("live progress")
	}
}

func TestAutomaticQueuedEffort(t *testing.T) {
	a := newSession()
	a.ID, a.Thread, a.State = uid(), "thread", "ready"
	a.Installation.Agent = "codex"
	a.Installation.Features.Effort = true
	a.Installation.Reasoning = map[string][]string{"gpt-6.3-astra": {"high", "max", "ultra", "persistent"}}
	a.Automatic = true
	a.Queue = []Item{{ID: uid(), Role: "user", Text: "继续核对分页", State: "queued", EffortModel: "auto", Effort: "ultra"}}
	a.Model = "gpt-6.3-astra"
	cmd := a.claim()
	if cmd.params["effort"] != "ultra" || len(a.Queue) != 0 {
		t.Fatal("expected queued preference for assigned model")
	}
}
