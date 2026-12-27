package live

import "testing"

func TestCodexNativeApproval(t *testing.T) {
	a := newSession()
	a.ID, a.ExecutionID, a.Thread, a.Turn, a.State = uid(), uid(), "thread", "turn", "running"
	a.Installation.Agent = "codex"
	a.Directory = t.TempDir()
	request := frame{Method: "item/commandExecution/requestApproval", ID: encode(91), Params: encode(object{
		"threadId": a.Thread, "turnId": a.Turn, "itemId": "tool-1", "command": "gh issue list --state open --json number", "cwd": a.Directory,
		"availableDecisions": []string{"accept", "decline"},
	})}
	_, changed, why := a.receive(action{}, request)
	if !changed || why != "" || len(a.Decisions) != 1 {
		t.Fatal(why)
	}
	d := a.Decisions[0]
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
