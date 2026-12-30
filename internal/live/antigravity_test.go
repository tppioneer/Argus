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
	for _, action := range []string{"steer", "promote"} {
		t.Run(action, func(t *testing.T) { runAgyConversation(t, action) })
	}
}
func runAgyConversation(t *testing.T, action string) {
	root := t.TempDir()
	for _, k := range []string{"HOME", "USERPROFILE"} {
		t.Setenv(k, root)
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
	c := Command{Effort: "high", EffortModel: "fixture", Access: "auto", Program: os.Args[0], Agent: "agy", ID: uid(), Action: "new", Text: "please review", Directory: s.directory, ProjectID: useDefaultProject(t, s).ID, ReadPath: "sum.js"}
	if err := os.WriteFile(filepath.Join(s.directory, "sum.js"), []byte("// sum"), 0600); err != nil {
		t.Fatal(err)
	}
	id, e := s.Dispatch(c)
	if e != nil {
		t.Fatal(e)
	}
	c.Access = ""
	for i, value := range []string{"人工复核", "允许一次"} {
		for end := time.Now().Add(8 * time.Second); ; {
			snap, _ := s.Snapshot()
			v := snap.Sessions[0]
			if len(v.Decisions) > i {
				d := v.Decisions[i]
				if v.Access == nil || v.Access.Native != "auto" || v.Access.Source != "acp" {
					t.Fatal(v.Access)
				}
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
			c.Action = action
			c.Turn = v.Turn
			c.ID = uid()
			c.Text = "focus"
			c.Session = id
			c.ReadPath = ""
			if action == "promote" {
				queued := c
				queued.Action = "enqueue"
				if _, e = s.Dispatch(queued); e != nil {
					t.Fatal(e)
				}
				c.Target, c.ID, c.Text = queued.ID, uid(), ""
			}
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
			if v.Messages[len(v.Messages)-1].Text == "resumed with attachment" && v.Thread == "thread" {
				return
			}
			var confirmed bool
			for _, it := range v.Messages {
				if it.Role == "guide" && it.State == "recorded" && it.ACPReceipt != nil && it.ACPReceipt.Reason == "end_turn" {
					confirmed = true
				}
			}
			if !confirmed || v.Messages[len(v.Messages)-1].Text != "done" {
				t.Fatal("missing guide receipt or continuation")
			}
			if v.Context == nil || v.Context.Used != 2400 || v.Context.Capacity != 128000 {
				t.Fatal("ACP usage", v.Context)
			}
			c.ID, c.Action, c.Text, c.Turn = uid(), "close", "", ""
			if _, e = s.Dispatch(c); e != nil {
				t.Fatal(e)
			}
			c.ID, c.Action, c.Text = uid(), "send", "follow up"
			c.Files = []Attachment{{Name: "log.txt", Data: "cHJvb2Y="}}
			if receipt := s.ResumeAndSend(c); receipt.ID != v.ID {
				t.Fatal(receipt.Problem)
			}
			continue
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
	i.AccessModes = []string{"default", "auto"}
	i.DefaultModel = "fixture"
	setLevels(&i, "fixture", []string{"low", "high"})
	i.Features = agent.Features{Effort: true, SessionAccess: true, WorkerTools: true, Resume: true, Text: true, ReadOnly: true, Queue: true, Steer: true, Interrupt: true, Questions: true, Permission: true, ProjectRead: true}
	return i
}
func agyPeer() {
	enc := json.NewEncoder(os.Stdout)
	dec := json.NewDecoder(os.Stdin)
	var v struct {
		ID     int
		Method string
		Params json.RawMessage
	}
	read := func() {
		if dec.Decode(&v) != nil {
			os.Exit(1)
		}
	}
	reply := func(r object) { enc.Encode(object{"jsonrpc": "2.0", "id": v.ID, "result": r}) }
	read()
	reply(object{"protocolVersion": 1, "agentInfo": object{"name": "Antigravity ACP Server"}, "agentCapabilities": object{"sessionCapabilities": object{"resume": object{}}}})
	read()
	if v.Method == "session/resume" && strings.Contains(string(v.Params), "thread") {
		reply(object{"sessionId": "thread", "configOptions": []object{{"id": "model", "currentValue": "fixture"}}})
		read()
		if v.Method != "session/prompt" || !strings.Contains(string(v.Params), "follow up") || !strings.Contains(string(v.Params), "proof") {
			os.Exit(6)
		}
		enc.Encode(object{"jsonrpc": "2.0", "method": "session/update", "params": object{"sessionId": "thread", "update": object{"sessionUpdate": "agent_message_chunk", "content": object{"type": "text", "text": "resumed with attachment"}}}})
		reply(object{"stopReason": "end_turn"})
		return
	}
	option := object{"id": "mode", "currentValue": "default", "options": []object{{"value": "default"}, {"value": "auto"}}}
	thought := object{"id": "thought_level", "category": "thought_level", "currentValue": "low", "options": []object{{"value": "low"}, {"value": "high"}}}
	opts := []object{{"id": "model", "currentValue": "fixture"}, option, thought}
	reply(object{"sessionId": "thread", "configOptions": opts})
	read()
	var selectLevel struct{ SessionID, ConfigID, Value string }
	if v.Method != "session/set_config_option" || json.Unmarshal(v.Params, &selectLevel) != nil || selectLevel.SessionID != "thread" || selectLevel.ConfigID != "thought_level" || selectLevel.Value != "high" {
		os.Exit(9)
	}
	thought["currentValue"] = selectLevel.Value
	reply(object{"configOptions": opts})
	read()
	var mode struct{ SessionID, ConfigID, Value string }
	if v.Method != "session/set_config_option" || json.Unmarshal(v.Params, &mode) != nil || mode.SessionID != "thread" || mode.ConfigID != "mode" || mode.Value != "auto" {
		os.Exit(8)
	}
	option["currentValue"] = mode.Value
	reply(object{"configOptions": []object{option}})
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
	reply(object{"stopReason": "cancelled"})
	v.ID = int(guide["id"].(float64))
	enc.Encode(object{"jsonrpc": "2.0", "method": "session/update", "params": object{"sessionId": "thread", "update": object{"sessionUpdate": "usage_update", "used": 2400, "size": 128000}}})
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
	cmd := agyCommand(ctx, path, root)
	h, e := probeACP(ctx, cmd)
	if e != nil || !h.AgentCapabilities.MCPCapabilities.HTTP || h.AgentInfo.Name != "Antigravity ACP Server" {
		t.Fatal("worker handshake", e)
	}
	t.Log("worker profile handshake, HTTP MCP advertised")
}

// Exercise the production probe and command arguments against a signed-in
// stdio peer. Use the native profile without writing a replacement policy.
func TestAgySetup(t *testing.T) {
	if _, err := exec.LookPath("node"); err != nil {
		t.Skip("node is required for the ACP fixture")
	}
	root := t.TempDir()
	for _, k := range []string{"HOME", "USERPROFILE"} {
		t.Setenv(k, root)
	}
	path := filepath.Join(root, "agy.cjs")
	const peer = `
const fs=require('fs')
const args=process.argv.slice(2)
if(args[0]==='--version') console.log('1.6.2')
else if(args.includes('--help')) console.log('--sandbox --app-data-dir --include-default-customizations --stdio --disable-telemetry --login')
else if(args[0]==='models') console.log("gemini-4-neon-high            Gemini Neon (High)\ngemini-4-neon-low             Gemini Neon (Low)")
else {
 const dir='antigravity-cli'
 fs.readFileSync(require('path').join(process.env.HOME,'.gemini',dir,'settings.json'))
 require('readline').createInterface({input:process.stdin}).on('line',line=>{
  const {id,method}=JSON.parse(line)
  const result={
   initialize:{protocolVersion:1,agentInfo:{name:'Antigravity ACP Server'}},
   'session/new':{sessionId:'setup',configOptions:[{id:'model',currentValue:'gemini-4-neon-high'}],models:{currentModelId:'gemini-4-neon-high'}}
  }[method]
  console.log(JSON.stringify({jsonrpc:'2.0',id,result}))
 })
}`
	if err := os.WriteFile(path, []byte(peer), 0600); err != nil {
		t.Fatal(err)
	}
	dir := filepath.Join(root, ".gemini", "antigravity-cli")
	if err := os.MkdirAll(dir, 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "settings.json"), []byte("{}"), 0600); err != nil {
		t.Fatal(err)
	}
	check := func() os.FileInfo {
		t.Helper()
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()
		info := inspectAgy(ctx, agent.Installation{Agent: "agy", Path: path})
		if !info.Usable() || info.SetupStage != "ready" || info.Account != "已登录" || info.LoginAction != "" || info.DefaultModel != "gemini-4-neon-high" || strings.Join(info.Models, ",") != "gemini-4-neon-high,gemini-4-neon-low" || info.ModelSource != "ACP + agy models" {
			t.Fatal(info)
		}

		file, err := os.Stat(filepath.Join(root, ".gemini", "antigravity-cli", "settings.json"))
		if err != nil {
			t.Fatal(err)
		}
		return file
	}
	first := check()
	again := check()
	if !os.SameFile(first, again) || !first.ModTime().Equal(again.ModTime()) {
		t.Fatal("expected original profile to be preserved")
	}
}
