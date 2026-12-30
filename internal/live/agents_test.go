package live

import (
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"

	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func TestOpenCodeSession(t *testing.T) {
	exe := os.Getenv("ARGUS_TEST_OPENCODE")
	if exe == "" {
		t.Skip("set ARGUS_TEST_OPENCODE to an official OpenCode executable")
	}
	root := t.TempDir()
	for _, key := range []string{"HOME", "USERPROFILE", "XDG_CACHE_HOME", "XDG_DATA_HOME", "XDG_STATE_HOME"} {
		t.Setenv(key, root)
	}
	t.Setenv("PATH", filepath.Dir(exe)+string(os.PathListSeparator)+os.Getenv("PATH"))
	var effortSeen atomic.Bool
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		raw, _ := io.ReadAll(r.Body)
		if strings.Contains(string(raw), `"reasoning_effort":"high"`) {
			effortSeen.Store(true)
		}
		w.Header().Set("Content-Type", "text/event-stream")
		fmt.Fprintln(w, `data: {"id":"mock","object":"chat.completion.chunk","model":"tiny","created":12345,"choices":[{"index":0,"delta":{"role":"assistant","content":"local reply"},"finish_reason":"stop"}],"usage":{"prompt_tokens":4,"completion_tokens":2,"total_tokens":6}}`)
		fmt.Fprint(w, "\ndata: [DONE]\n\n")
	}))
	defer srv.Close()
	cfg := fmt.Sprintf(`{"enabled_providers":["local"],"provider":{"local":{"npm":"@ai-sdk/openai-compatible","name":"local","options":{"baseURL":"%s/v1","apiKey":"demo"},"models":{"tiny":{"name":"tiny","reasoning":true,"limit":{"context":64000,"output":8192},"variants":{"high":{"reasoningEffort":"high"}}},"small":{"name":"small"}}}}}`, srv.URL)
	t.Setenv("XDG_CONFIG_HOME", filepath.Join(root, "opencode"))
	dir := filepath.Join(root, "opencode", "opencode")
	if e := os.MkdirAll(dir, 0700); e != nil {
		t.Fatal(e)
	}
	if e := os.WriteFile(filepath.Join(dir, "opencode.json"), []byte(cfg), 0600); e != nil {
		t.Fatal(e)
	}
	s, e := open(root, []string{})
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	useDefaultProject(t, s)
	if e = s.SavePreferences(AgentPreferences{ModelMode: "fixed", OpenModel: "local/tiny", Products: map[string]ProductModels{"opencode": {Default: "local/tiny", Pool: []string{"local/tiny", "local/small"}, Extra: map[string]string{"local/small": "local"}}}}); e != nil {
		t.Fatal(e)
	}
	c := Command{ID: uid(), Action: "new", Agent: "opencode", EffortModel: "local/tiny", Effort: "high", Program: exe, Text: "hello", Directory: s.directory, ProjectID: s.projects[0].ID}
	origin := newSession()
	origin.Session = Session{ID: uid(), Title: "Issue 1051", ProjectID: c.ProjectID, Directory: s.directory, State: "offline", Changes: []Change{{Path: "sum.js", Before: "previous", After: "edited", Version: 1}}}
	origin.put(Item{ID: uid(), Role: "user", Text: "fix sum", State: "recorded"})
	s.sessions[origin.ID] = origin
	preview, e := s.HandoffPreview(origin.ID)
	if e != nil {
		t.Fatal(e)
	}
	c.Origin = origin.ID
	c.TransferScope = preview.Scope
	c.Text = preview.Prompt + "next step"
	var thread string
	for _, action := range []string{"new", "close", "resume", "send"} {
		if action == "send" {
			snap, _ := s.Snapshot()
			if e = s.SetSessionAccess(c.Session, snap.Sessions[0].Seq, "auto"); e != nil {
				t.Fatal(e)
			}
			if e = s.SetSessionModel(c.Session, "local/small"); e != nil {
				t.Fatal(e)
			}
		}
		c.Action = action
		c.ID = uid()
		id, e := s.Dispatch(c)
		if e != nil {
			t.Fatal(action, e)
		}
		c.Session = id
		c.Origin = ""
		c.TransferScope = ""
		c.Text = "continue"
		if action == "close" || action == "resume" {
			continue
		}
		end := time.Now().Add(70 * time.Second)
		for {
			snap, e := s.Snapshot()
			if e != nil {
				t.Fatal(e)
			}
			v := snap.Sessions[0]
			if v.State == "ready" {
				if v.Thread == "" || thread != "" && thread != v.Thread || v.Messages[len(v.Messages)-1].Text != "local reply" {
					t.Fatal("open reply", v.Notice)
				}
				if action == "new" && (!effortSeen.Load() || v.Context == nil || v.Context.Used != 4 || v.Context.Capacity != 64000) {
					t.Fatal("run variant and usage", v.Context, effortSeen.Load(), v.Installation.Reasoning["local/tiny"])
				}
				if v.Origin != origin.ID || len(v.Snapshots) != 1 {
					t.Fatal("handoff origin")
				}
				if action == "send" && (v.Access == nil || v.Access.Source != "run" || v.Access.Native != "auto") {
					t.Fatal("OpenCode Run preset")
				}
				if action == "send" && v.Messages[len(v.Messages)-1].Model != "local/small" {
					t.Fatal("OpenCode model selection")
				}
				thread = v.Thread
				break
			}
			if time.Now().After(end) {
				t.Fatal("open session timeout")
			}
			time.Sleep(100 * time.Millisecond)
		}
	}
	checkTitleSync(t, s, c.Session, false, "本地模型联调")
	checkWorker(t, s, c)
}
func checkWorker(t *testing.T, s *Service, c Command) {
	t.Helper()
	exe := c.Program
	var e error
	bot := ProjectBot{ID: uid(), ProjectID: c.ProjectID, Limit: 3, Name: "read-only"}
	if _, e = s.db.Exec("INSERT INTO project_bots VALUES(?,?,1,?)", bot.ID, bot.ProjectID, string(encode(bot))); e != nil {
		t.Fatal(e)
	}
	b := Batch{ID: uid(), BotID: bot.ID, State: "approved", Program: exe, Worker: c.Agent, ProjectID: bot.ProjectID, Authorization: uid(), Mode: "read", Sources: []string{"upload"}, Tasks: []Task{{ID: uid(), Title: "upload", Mode: "read", State: "ready", Sources: []int{1}, Checks: []string{"cause"}}}}
	if e = s.saveBatch(&b); e != nil {
		t.Fatal(e)
	}
	if _, e = s.ControlBatch(BatchAction{BatchID: b.ID, Action: "start", Revision: b.Revision}); e != nil {
		t.Fatal(e)
	}
	for end := time.Now().Add(time.Minute); time.Now().Before(end); {
		batches, err := s.BotBatches(bot.ID)
		if err != nil {
			t.Fatal(err)
		}
		if batches[0].State == "done" && batches[0].Tasks[0].ResultID != "" {
			t.Log("Agent worker delivered independent bot receipt")
			return
		}
		time.Sleep(100 * time.Millisecond)
	}
	t.Fatal("waiting for worker")
}
func TestImportHistory(t *testing.T) {
	root := t.TempDir()
	s, e := open(root, []string{})
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	t.Setenv("CODEX_HOME", root)
	dir := filepath.Join(root, "sessions")
	if e = os.Mkdir(dir, 0700); e != nil {
		t.Fatal(e)
	}
	data := []string{string(encode(object{"type": "session_meta", "payload": object{"id": "local", "cwd": s.directory}})), `{"type":"event_msg","payload":{"type":"user_message","message":"review"}}`}
	if e = os.WriteFile(filepath.Join(dir, "session.jsonl"), []byte(strings.Join(data, "\n")), 0600); e != nil {
		t.Fatal(e)
	}
	if e = s.SavePreferences(AgentPreferences{Index: true}); e != nil {
		t.Fatal(e)
	}
	n, e := s.ImportHistory(useDefaultProject(t, s).ID)
	if e != nil || n != 1 {
		t.Fatal(n, e)
	}
	if e = s.PinHistory(s.order[0], true); e != nil {
		t.Fatal(e)
	}
}

func TestOpenCodeACP(t *testing.T) {
	exe := os.Getenv("ARGUS_TEST_OPENCODE")
	if exe == "" {
		t.Skip("set ARGUS_TEST_OPENCODE to an official OpenCode executable")
	}
	root := t.TempDir()
	for _, k := range []string{"HOME", "USERPROFILE", "XDG_CACHE_HOME", "XDG_DATA_HOME", "XDG_STATE_HOME"} {
		t.Setenv(k, root)
	}
	t.Setenv("PATH", filepath.Dir(exe)+string(os.PathListSeparator)+os.Getenv("PATH"))
	seen := make(chan bool, 6)
	var askRead atomic.Bool
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		raw, _ := io.ReadAll(r.Body)
		seen <- strings.Contains(string(raw), "source-witness")
		if askRead.Swap(false) {
			w.Header().Set("Content-Type", "text/event-stream")
			call := object{"index": 0, "id": "inspect_file", "type": "function", "function": object{"name": "read", "arguments": string(encode(object{"filePath": "sum.js"}))}}
			delta := object{"role": "assistant", "tool_calls": []object{call}}
			fmt.Fprintf(w, "data: %s\n\ndata: [DONE]\n\n", encode(object{"id": "inspect", "object": "chat.completion.chunk", "model": "tiny", "created": 12345, "choices": []object{{"index": 0, "delta": delta, "finish_reason": "tool_calls"}}}))
			return
		}
		if strings.Contains(string(raw), "cancel-now") {
			select {
			case <-r.Context().Done():
				return
			case <-time.After(12 * time.Second):
			}
		}
		w.Header().Set("Content-Type", "text/event-stream")
		fmt.Fprintln(w, `data: {"id":"fixture","object":"chat.completion.chunk","model":"tiny","created":12345,"choices":[{"index":0,"delta":{"role":"assistant","content":"read ok"},"finish_reason":"stop"}],"usage":{"prompt_tokens":4,"completion_tokens":2,"total_tokens":6}}`)
		fmt.Fprint(w, "\ndata: [DONE]\n\n")
	}))
	defer srv.Close()
	s, e := open(root, []string{})
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	useDefaultProject(t, s)
	if e = s.SavePreferences(AgentPreferences{ModelMode: "fixed", OpenModel: "local/tiny", Products: map[string]ProductModels{"opencode": {Default: "local/tiny", Pool: []string{"local/tiny", "local/small"}, Extra: map[string]string{"local/small": "local"}}}}); e != nil {
		t.Fatal(e)
	}
	if e = os.WriteFile(filepath.Join(s.directory, "sum.js"), []byte("// source-witness"), 0600); e != nil {
		t.Fatal(e)
	}
	useDefaultProject(t, s)
	// Seed only the loopback provider in the isolated configuration directory.
	s.prepareProvider = func(root string) {
		dir := filepath.Join(root, "config", "opencode")
		os.MkdirAll(dir, 0700)
		cfg := fmt.Sprintf(`{"permission":{"read":"ask"},"enabled_providers":["local"],"provider":{"local":{"npm":"@ai-sdk/openai-compatible","name":"local","options":{"baseURL":"%s/v1","apiKey":"demo"},"models":{"tiny":{"name":"tiny","reasoning":true,"limit":{"context":64000,"output":8192},"variants":{"high":{"reasoningEffort":"high"}}},"small":{"name":"small"}}}}}`, srv.URL)
		os.WriteFile(filepath.Join(dir, "opencode.json"), []byte(cfg), 0600)
	}
	c := Command{Agent: "opencode-acp", EffortModel: "local/tiny", Effort: "high", Program: exe, Directory: s.directory, ProjectID: s.projects[0].ID}
	act := func(action, text string) {
		c.Action = action
		c.Text = text
		c.ID = uid()
		id, e := s.Dispatch(c)
		if e != nil {
			t.Fatal(action, e)
		}
		c.Session = id
		c.ReadPath = ""
	}
	wait := func(count int) View {
		for end := time.Now().Add(55 * time.Second); time.Now().Before(end); {
			data, e := s.Snapshot()
			if e != nil {
				t.Fatal(e)
			}
			a := data.Sessions[0]
			if a.State == "ready" && len(a.Queue) == 0 {
				if len(a.Messages) < count || a.Thread == "" {
					t.Fatal(a.State, a.Notice, len(a.Messages))
				}
				return a
			}
			if a.Notice != "" && a.Paused {
				t.Fatal(a.Notice)
			}
			time.Sleep(80 * time.Millisecond)
		}
		t.Fatal("waiting for ACP")
		return View{}
	}
	c.ReadPath = "sum.js"
	act("new", "read")
	act("enqueue", "continue")
	first := wait(4)
	if first.Context == nil || first.Context.Used != 4 || first.Context.Capacity != 64000 {
		t.Fatal("ACP usage", first.Context)
	}
	if !<-seen {
		t.Fatal("missing attached source")
	}
	<-seen
	act("close", "")
	act("resume", "")
	if e = s.SetSessionModel(c.Session, "local/small"); e != nil {
		t.Fatal(e)
	}
	act("close", "")
	c.ID, c.Action, c.Text = uid(), "send", "switch model"
	if receipt := s.ResumeAndSend(c); receipt.ID != first.ID {
		t.Fatal("ACP resume send", receipt.Problem)
	}
	switched := wait(6)
	if switched.Thread != first.Thread || switched.Messages[5].Model != "local/small" || switched.Messages[1].Model != "local/tiny" {
		t.Fatal("ACP reply models")
	}
	<-seen
	if e = s.SetSessionAccess(switched.ID, switched.Seq, "auto"); e != nil {
		t.Fatal(e)
	}
	askRead.Store(true)
	act("send", "inspect file")
	checked := wait(8)
	if len(checked.Decisions) != 1 || checked.Decisions[0].Access == nil || checked.Access == nil || checked.Decisions[0].State != "delivered" || checked.Decisions[0].Access.Source != "argus" || checked.Access.Native != "auto" {
		t.Fatal("OpenCode read approval", len(checked.Decisions), checked.Notice)
	}
	<-seen
	<-seen
	if e = s.SetSessionAccess(checked.ID, checked.Seq, "default"); e != nil {
		t.Fatal(e)
	}
	act("send", "cancel-now")
	select {
	case <-seen:
	case <-time.After(35 * time.Second):
		t.Fatal("awaiting prompt")
	}
	snap, _ := s.Snapshot()
	c.Turn = snap.Sessions[0].Turn
	act("stop", "")
	last := wait(9)
	if first.Thread != last.Thread || last.Notice != "已确认停止" {
		t.Fatal(last.Notice)
	}
	checkTitleSync(t, s, last.ID, false, "原会话联调")
}

func TestImportCurrentCodexHistory(t *testing.T) {
	for _, scope := range []string{"current", "all"} {
		t.Run(scope, func(t *testing.T) {
			root := t.TempDir()
			t.Setenv("CODEX_HOME", root)
			s, err := open(root, []string{})
			if err != nil {
				t.Fatal(err)
			}
			defer Close(s)
			dir := filepath.Join(root, "sessions")
			if err = os.MkdirAll(dir, 0700); err != nil {
				t.Fatal(err)
			}
			data := string(encode(object{"type": "session_meta", "payload": object{"id": "demo-01", "cwd": s.directory}})) + `
{"type":"response_item","payload":{"type":"message","role":"user","content":[{"type":"input_text","text":"hello"}]}}
{"type":"event_msg","payload":{"type":"item_completed","item":{"type":"UserMessage","content":[{"type":"text","text":"hello","text_elements":[]}]}}}
{"type":"response_item","payload":{"type":"message","role":"assistant","content":[{"type":"output_text","text":"hi"}]}}
{"type":"event_msg","payload":{"type":"item_completed","item":{"type":"AgentMessage","content":[{"type":"Text","text":"hi"}],"phase":"final_answer"}}}
`
			if err = os.WriteFile(filepath.Join(dir, "rollout-demo.jsonl"), []byte(data), 0600); err != nil {
				t.Fatal(err)
			}
			if err = s.SavePreferences(AgentPreferences{Index: true, Scope: scope}); err != nil {
				t.Fatal(err)
			}
			project := useDefaultProject(t, s).ID
			result, err := s.ImportHistoryReport(project)
			if err != nil || result.Imported != 1 || result.Skipped != 0 {
				t.Fatal(result, err)
			}
			if n, err := s.ImportHistory(project); err != nil || n != 0 {
				t.Fatal(n, err)
			}
			state, err := s.Snapshot()
			if err != nil || len(state.Sessions) != 1 {
				t.Fatal(err)
			}
			a := state.Sessions[0]
			if !a.Imported || a.ProjectID != project || a.Thread != "demo-01" || len(a.Messages) != 2 {
				t.Fatal("history copy")
			}
			if a.Messages[0].Role != "user" || a.Messages[0].Text != "hello" || a.Messages[1].Role != "assistant" || a.Messages[1].Text != "hi" {
				t.Fatal("history order")
			}
		})
	}
}
