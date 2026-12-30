package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"encoding/json"
	"os"
	"os/exec"
	"testing"
	"time"
)

type zFixture struct{}

func (zFixture) ID() string { return "zcode" }
func (zFixture) Discover() []agent.Installation {
	return []agent.Installation{{Agent: "zcode", Path: os.Args[0]}}
}
func (zFixture) Inspect(_ context.Context, i agent.Installation) agent.Installation {
	i.Version = "fixture"
	i.DefaultModel = "local/tiny"
	i.Models = []string{"local/tiny", "local/small"}
	i.Features = agent.Features{ModelSwitch: true, Text: true, ReadOnly: true, Resume: true, Interrupt: true, Questions: true}
	return i
}
func TestZCodeSession(t *testing.T) {
	if os.Getenv("ARGUS_Z_PEER") == "1" {
		zcodePeer()
		os.Exit(0)
	}
	s, e := open(t.TempDir(), []string{})
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	s.catalog = agent.New(zFixture{})
	s.connection = func(ctx context.Context, n *nativeTurn) *exec.Cmd {
		cmd := exec.CommandContext(ctx, os.Args[0], "-test.run=^TestZCodeSession$")
		cmd.Env = append(os.Environ(), "ARGUS_Z_PEER=1")
		cmd.Dir = n.root
		return cmd
	}
	c := Command{Model: "local/tiny", Program: os.Args[0], Agent: "zcode", Text: "review", Directory: s.directory, ProjectID: useDefaultProject(t, s).ID}
	act := func(action string) {
		c.ID = uid()
		c.Action = action
		id, e := s.Dispatch(c)
		if e != nil {
			t.Fatal(action, e)
		}
		c.Session = id
	}
	wait := func(ready func(View) bool) View {
		for end := time.Now().Add(8 * time.Second); ; {
			snap, _ := s.Snapshot()
			v := snap.Sessions[0]
			if ready(v) {
				return v
			}
			if time.Now().After(end) {
				t.Fatal(v.State, v.Notice, v.NativeCursor)
			}
			time.Sleep(20 * time.Millisecond)
		}
	}
	act("new")
	v := wait(func(v View) bool { return len(v.Decisions) > 0 })
	d := v.Decisions[0]
	if !d.Permission || d.Origin == "" {
		t.Fatal("permission source")
	}
	_, e = s.ResolveDecision(Resolution{ID: uid(), Session: v.ID, ExecutionID: v.ExecutionID, RequestID: d.ID, Scope: d.Scope, Revision: d.Revision, Answers: map[string]string{"permission": "允许一次"}})
	if e != nil {
		t.Fatal(e)
	}
	v = wait(func(v View) bool { return len(v.Decisions) > 1 })
	d = v.Decisions[1]
	_, e = s.ResolveDecision(Resolution{ID: uid(), Session: v.ID, ExecutionID: v.ExecutionID, RequestID: d.ID, Scope: d.Scope, Revision: d.Revision, Answers: map[string]string{"范围": "仅分析"}})
	if e != nil {
		t.Fatal(e)
	}
	v = wait(func(v View) bool { return v.State == "ready" })
	if v.NativeCursor != 3 || v.Messages[len(v.Messages)-1].Text != "已分析" || v.Decisions[0].State != "delivered" {
		t.Fatal(v.Notice, v.NativeCursor, v.Model)
	}
	replyIndex := len(v.Messages) - 1
	act("close")
	if e = s.SetSessionModel(v.ID, "local/small"); e != nil {
		t.Fatal(e)
	}
	c.Model = ""
	act("resume")
	act("send")
	v = wait(func(v View) bool { return v.NativeCursor == 4 })
	c.Turn = v.Turn
	act("stop")
	v = wait(func(v View) bool { return v.State == "ready" })
	if v.Model != "local/small" || v.Messages[replyIndex].Model != "local/tiny" || v.Notice != "已确认停止" || v.NativeCursor != 5 {
		t.Fatal(v.Notice, v.NativeCursor, v.Model)
	}
}
func zcodePeer() {
	dec := json.NewDecoder(os.Stdin)
	enc := json.NewEncoder(os.Stdout)
	var f frame
	read := func() {
		if dec.Decode(&f) != nil {
			os.Exit(1)
		}
	}
	reply := func(r object) { enc.Encode(object{"id": f.ID, "result": r}) }
	// Normal host negotiation interleaved with a model call. Nothing
	// from the cipher service should become a user approval or a message.
	// The stop writer and the callback responder run concurrently. Keep
	// both messages and verify each by identity, regardless of arrival order.
	var pendingStop json.RawMessage
	negotiate := func(id string) {
		enc.Encode(object{"id": id, "method": "interaction/requestCredentialCipher", "params": object{}})
		var x struct {
			ID, Method string
			Error      struct{ Code int }
		}
		if dec.Decode(&x) != nil {
			os.Exit(10)
		}
		if id == "host-tools" && x.Method == "session/stop" && x.ID != "" {
			pendingStop = encode(x.ID)
			x.Method = ""
			if dec.Decode(&x) != nil {
				os.Exit(10)
			}
		}
		if x.Method != "" || x.ID != id || x.Error.Code != -32601 {
			os.Exit(10)
		}
	}
	read()
	negotiate("host-setup")
	resume := f.Method == "session/resume"
	var start struct {
		Workspace     object
		ToolAllowlist []string
	}
	if json.Unmarshal(f.Params, &start) != nil || len(start.ToolAllowlist) != 0 {
		os.Exit(2)
	}
	cursor := 0
	if resume {
		cursor = 3
	}
	tiny := object{"providerId": "local", "modelId": "tiny"}
	small := object{"providerId": "local", "modelId": "small"}
	models := object{"current": tiny, "available": []object{{"ref": tiny}, {"ref": small, "reasoning": object{"levels": []object{{"value": "enabled"}}, "defaultLevel": "enabled"}}}}
	snap := object{"protocol": object{"name": "ZCode Protocol", "version": 1}, "session": object{"workspace": start.Workspace, "sessionId": "z", "mode": "build", "status": "idle"}, "settings": object{"permission": object{"mode": "guarded"}, "model": models}, "runtime": object{"eventSeq": cursor}}
	reply(snap)
	read()
	if resume {
		var choice struct {
			SessionID                  string
			Model                      zModel
			PersistAsWorkspaceLastUsed *bool
		}
		if f.Method != "session/setModel" || json.Unmarshal(f.Params, &choice) != nil || choice.SessionID != "z" || choice.Model.id() != "local/small" || choice.Model.Options.ReasoningLevel != "enabled" || choice.PersistAsWorkspaceLastUsed == nil || *choice.PersistAsWorkspaceLastUsed {
			os.Exit(9)
		}
		models["current"] = small
		models["available"] = []object{{"ref": small}}
		reply(snap)
		read()
	}
	if f.Method != "session/subscribe" {
		os.Exit(3)
	}
	reply(object{"sessionId": "z", "eventSeq": cursor, "events": []object{}, "snapshot": snap})
	read()
	if f.Method != "session/send" {
		os.Exit(4)
	}
	reply(object{"sessionId": "z", "accepted": true, "stateRevision": 1})
	event := func(seq int, kind string, p object) {
		enc.Encode(object{"method": "session/event", "params": object{"eventId": uid(), "sessionId": "z", "turnId": "turn", "seq": seq, "type": kind, "payload": p}})
	}
	event(cursor+1, "turn.started", object{})
	negotiate("host-tools")
	if resume {
		if pendingStop != nil {
			f = frame{ID: pendingStop, Method: "session/stop"}
		} else {
			read()
		}
		if f.Method != "session/stop" {
			os.Exit(5)
		}
		reply(object{})
		event(5, "turn.completed", object{"resultType": "cancelled"})
		return
	}
	enc.Encode(object{"id": 12, "method": "interaction/requestPermission", "params": object{"sessionId": "z", "requestId": "p", "toolCallId": "read-1", "toolName": "Read", "input": object{"path": "README.md"}, "options": []object{{"name": "允许一次", "response": object{"decision": "allow"}}, {"name": "拒绝", "response": object{"decision": "deny"}}}}})
	read()
	var decision struct{ Decision string }
	if json.Unmarshal(f.Result, &decision) != nil || decision.Decision != "allow" {
		os.Exit(6)
	}
	enc.Encode(object{"id": 13, "method": "interaction/requestUserInput", "params": object{"sessionId": "z", "requestId": "q", "questions": []object{{"question": "范围", "header": "确认", "options": []object{{"label": "仅分析"}}}}}})
	read()
	var answer struct{ Action string }
	if json.Unmarshal(f.Result, &answer) != nil || answer.Action != "accept" {
		os.Exit(7)
	}
	for range 2 {
		event(2, "part.delta", object{"delta": "已", "field": "text"})
	}
	event(3, "turn.completed", object{"resultType": "success", "response": "已分析"})
}
