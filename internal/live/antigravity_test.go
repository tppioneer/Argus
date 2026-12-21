package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestAgyFlow(t *testing.T) {
	if os.Getenv("ARGUS_AGY_PEER") == "1" {
		agyPeer()
		os.Exit(0)
	}
	root := t.TempDir()
	for _, k := range []string{"HOME", "USERPROFILE"} {
		t.Setenv(k, root)
	}
	if err := agySettings(true); err != nil {
		t.Fatal(err)
	}
	s, e := open(root, []string{})
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	s.connection = func(ctx context.Context, n *nativeTurn) *exec.Cmd {
		cmd := exec.CommandContext(ctx, os.Args[0], "-test.run=^TestAgyFlow$")
		cmd.Env = append(os.Environ(), "ARGUS_AGY_PEER=1")
		cmd.Dir = n.root
		return cmd
	}
	s.catalog = agent.New(agyFixture{})
	c := Command{Program: os.Args[0], Agent: "agy", ID: uid(), Action: "new", Text: "please review", Directory: s.directory, ProjectID: s.projects[0].ID, ReadPath: "sum.js"}
	if err := os.WriteFile(filepath.Join(s.directory, "sum.js"), []byte("// sum"), 0600); err != nil {
		t.Fatal(err)
	}
	id, e := s.Dispatch(c)
	if e != nil {
		t.Fatal(e)
	}
	for i, value := range []string{"人工复核", "允许一次"} {
		for end := time.Now().Add(8 * time.Second); ; {
			snap, _ := s.Snapshot()
			v := snap.Sessions[0]
			if len(v.Decisions) > i {
				d := v.Decisions[i]
				_, e = s.ResolveDecision(Resolution{ID: uid(), Session: id, ExecutionID: v.ExecutionID, RequestID: d.ID, Scope: d.Scope, Revision: d.Revision, Answers: map[string]string{d.Questions[0].ID: value}})
				if e != nil {
					t.Fatal(e)
				}
				break
			}
			if time.Now().After(end) {
				t.Fatal("await request", v.State, v.Notice)
			}
			time.Sleep(20 * time.Millisecond)
		}
	}
	for end := time.Now().Add(5 * time.Second); ; {
		snap, _ := s.Snapshot()
		v := snap.Sessions[0]
		if v.Decisions[1].State == "delivered" {
			c.Action = "steer"
			c.Turn = v.Turn
			c.ID = uid()
			c.Text = "focus"
			c.Session = id
			c.ReadPath = ""
			if _, e = s.Dispatch(c); e != nil {
				t.Fatal(e)
			}
			break
		}
		if time.Now().After(end) {
			t.Fatal(v.Notice)
		}
		time.Sleep(20 * time.Millisecond)
	}
	for end := time.Now().Add(5 * time.Second); ; {
		snap, _ := s.Snapshot()
		v := snap.Sessions[0]
		if v.State == "ready" && v.Notice == "" {
			return
		}
		if time.Now().After(end) {
			t.Fatal(v.State, v.Notice)
		}
		time.Sleep(20 * time.Millisecond)
	}
}

type agyFixture struct{}

func (agyFixture) ID() string { return "agy" }
func (agyFixture) Discover() []agent.Installation {
	return []agent.Installation{{Agent: "agy", Path: os.Args[0]}}
}
func (agyFixture) Inspect(_ context.Context, i agent.Installation) agent.Installation {
	i.Version = "fixture"
	i.DefaultModel = "fixture"
	i.Features = agent.Features{Text: true, ReadOnly: true, Steer: true, Interrupt: true, Questions: true, Permission: true, ProjectRead: true}
	return i
}
func agyPeer() {
	enc := json.NewEncoder(os.Stdout)
	dec := json.NewDecoder(os.Stdin)
	var v struct {
		ID     int
		Method string
	}
	read := func() {
		if dec.Decode(&v) != nil {
			os.Exit(1)
		}
	}
	reply := func(r object) { enc.Encode(object{"jsonrpc": "2.0", "id": v.ID, "result": r}) }
	read()
	reply(object{"protocolVersion": 1})
	read()
	reply(object{"sessionId": "thread", "configOptions": []object{{"id": "model", "currentValue": "fixture"}}})
	read()
	ask := func(method string, p object) string {
		p["sessionId"] = "thread"
		enc.Encode(object{"jsonrpc": "2.0", "method": method, "params": p, "id": method})
		var a object
		if dec.Decode(&a) != nil {
			os.Exit(2)
		}
		return string(encode(a))
	}
	form := ask("elicitation/create", object{"mode": "form", "message": "选择", "requestedSchema": object{"properties": object{"choice": object{"type": "string", "enum": []string{"人工复核", "自动"}}}}})
	files, _ := filepath.Glob("source-*")
	if len(files) != 1 {
		os.Exit(3)
	}
	abs, _ := filepath.Abs(files[0])
	result := ask("session/request_permission", object{"toolCall": object{"kind": "read", "locations": []object{{"path": abs}}}, "options": []object{{"kind": "allow_once", "optionId": "once"}}})
	if !strings.Contains(form, "人工复核") || !strings.Contains(result, "once") {
		os.Exit(4)
	}
	var guide object
	if dec.Decode(&guide) != nil || !strings.Contains(string(encode(guide)), "focus") {
		os.Exit(5)
	}
	enc.Encode(object{"jsonrpc": "2.0", "method": "session/update", "params": object{"sessionId": "thread", "update": object{"sessionUpdate": "agent_message_chunk", "content": object{"type": "text", "text": "done"}}}})
	reply(object{"stopReason": "end_turn"})
}

func TestAgyHandshake(t *testing.T) {
	path := os.Getenv("ARGUS_TEST_AGY")
	if path == "" {
		t.Skip("set ARGUS_TEST_AGY for official agy")
	}
	root := t.TempDir()
	for _, k := range []string{"HOME", "USERPROFILE"} {
		t.Setenv(k, root)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	info := inspectAgy(ctx, agent.Installation{Agent: "agy", Path: path})
	if info.Protocol != "ACP v1" {
		t.Fatal(info.Version, info.Reason)
	}
	t.Log(info.Version, info.Protocol)
}
