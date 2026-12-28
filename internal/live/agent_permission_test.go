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
