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

// Run the native App Server against a local Responses fixture. No user data or credentials.
func assistantFixture(t *testing.T, steps ...func(string, int) object) (*Service, string, string, *atomic.Int32) {
	t.Helper()
	exe := os.Getenv("ARGUS_TEST_CODEX")
	if exe == "" {
		t.Skip("set ARGUS_TEST_CODEX to the official native executable")
	}
	root := t.TempDir()
	home := filepath.Join(root, "codex")
	if err := os.Mkdir(home, 0700); err != nil {
		t.Fatal(err)
	}
	t.Setenv("CODEX_HOME", home)
	t.Setenv("OPENAI_API_KEY", "")
	t.Setenv("CODEX_API_KEY", "")
	var calls, analyses atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasSuffix(r.URL.Path, "/responses") {
			http.NotFound(w, r)
			return
		}
		b, _ := io.ReadAll(r.Body)
		n := calls.Add(1)
		text := "已在支付回调中加入幂等检查，还没有运行单元测试。"
		if strings.Contains(string(b), "ARGUS_PROJECT_CONTEXT_V1") {
			analyses.Add(1)
			text = `{"findings":[{"kind":"gap","text":"要求修复后运行支付回调单元测试。原会话已回复，尚未看到测试结果。","refs":[1]}]}`
		} else if strings.Contains(string(b), "NO_PREDICTION") && strings.Contains(string(b), text) {
			text = "请运行支付回调的单元测试。"
		} else if strings.Contains(string(b), "请核对上一轮") {
			text = "已补充验证，支付回调单元测试通过。"
		}
		id := fmt.Sprintf("msg_%d", n)
		w.Header().Set("Content-Type", "text/event-stream")
		emit := func(name string, data object) {
			data["type"] = name
			fmt.Fprintf(w, "event: %s\ndata: %s\n\n", name, encode(data))
			w.(http.Flusher).Flush()
		}
		resp := object{"id": fmt.Sprintf("resp_%d", n), "status": "in_progress", "output": []object{}}
		item := object{"id": id, "type": "message", "role": "assistant", "content": []object{}}
		emit("response.created", object{"response": resp})
		if len(steps) > 0 && strings.Contains(string(b), "ARGUS_PROJECT_CONTEXT_V1") {
			if call := steps[0](string(b), int(analyses.Load())); call != nil {
				if call["type"] == "function_call" {
					emit("response.output_item.done", object{"output_index": 0, "item": call})
					resp["output"] = []object{call}
					resp["status"] = "completed"
					emit("response.completed", object{"response": resp})
					return
				}
				text = string(encode(call))
			}
		}
		emit("response.output_item.added", object{"output_index": 0, "item": item})
		emit("response.output_text.delta", object{"item_id": id, "output_index": 0, "content_index": 0, "delta": text})
		item["content"] = []object{{"type": "output_text", "text": text}}
		emit("response.output_item.done", object{"output_index": 0, "item": item})
		resp["status"] = "completed"
		resp["output"] = []object{item}
		if strings.Contains(string(b), "NO_PREDICTION") {
			resp["usage"] = object{"input_tokens": 10, "output_tokens": 4, "total_tokens": 14}
		}
		emit("response.completed", object{"response": resp})
	}))
	t.Cleanup(srv.Close)
	cfg := fmt.Sprintf("model = \"gpt-5.4\"\nmodel_provider = \"argus\"\n[model_providers.argus]\nname = \"Argus\"\nbase_url = %q\nwire_api = \"responses\"\n", srv.URL+"/v1")
	if e := os.WriteFile(filepath.Join(home, "config.toml"), []byte(cfg), 0600); e != nil {
		t.Fatal(e)
	}
	s, e := open(root, []string{exe})
	if e != nil {
		t.Fatal(e)
	}
	useDefaultProject(t, s)
	p := s.projects[0].ID
	s.DiscoverAgents()
	i, e := s.InspectAgent("codex", exe, true)
	if e != nil || !i.Usable() {
		t.Fatal(i.Reason, e)
	}
	if e = s.SetPool([]string{"gpt-5.4"}); e != nil {
		t.Fatal(e)
	}
	if _, e = s.EditProject(p, "", "订单系统", "orbit"); e != nil {
		t.Fatal(e)
	}
	return s, p, root, &analyses
}
func TestProjectAssistantConfirmation(t *testing.T) {
	s, p, root, calls := assistantFixture(t)
	defer func() {
		if s != nil {
			Close(s)
		}
	}()
	exe := os.Getenv("ARGUS_TEST_CODEX")
	cfg, e := s.ProjectAssistantSettings(p)
	if e != nil || cfg.Enabled || cfg.Mode != "assist" {
		t.Fatal(e, cfg)
	}
	options, err := s.ProjectAssistantOptions()
	if err != nil || len(options) == 0 || options[0].Agent != "codex" {
		t.Fatal(err, options)
	}
	cfg.Enabled = true
	cfg.ContextVersion = 1
	cfg.Agent = "codex"
	cfg.Program = exe
	cfg.Model = "gpt-5.4"
	cfg.Mode = "demand"
	if _, e = s.SaveProjectWithAssistant(p, "", "订单系统", "orbit", cfg); e != nil {
		t.Fatal(e)
	}
	start := time.Now()
	id, e := s.Dispatch(Command{Action: "new", ID: uid(), Program: exe, Agent: "codex", ProjectID: p, Directory: s.directory, Model: cfg.Model, Text: "支付回调重复入账，请修复后运行单元测试。"})
	if e != nil {
		t.Fatal(e)
	}
	wait := func(when func(AssistantView) bool) AssistantView {
		t.Helper()
		deadline := time.Now().Add(24 * time.Second)
		for {
			v, e := s.ReadProjectAssistant(p)
			if e != nil || v.Problem != "" || time.Now().After(deadline) {
				t.Fatal(e, v, calls.Load())
			}
			if when(v) {
				return v
			}
			time.Sleep(40 * time.Millisecond)
		}
	}
	v := wait(func(v AssistantView) bool { return len(v.Sessions) == 1 && v.Sessions[0].Phase == "已回复" })
	t.Log("first turn", time.Since(start), "background calls", calls.Load())
	if calls.Load() != 0 {
		t.Fatal(calls.Load())
	}
	start = time.Now()
	if _, e = s.AskProjectAssistant(p, v.Config.Revision, "还有什么没做？"); e != nil {
		t.Fatal(e)
	}
	v = wait(func(v AssistantView) bool { return len(v.Activity) > 0 && v.Sessions[0].CanSend })
	t.Log("analysis", time.Since(start), "calls", calls.Load())
	before, _ := s.Snapshot()
	x := v.Sessions[0]
	start = time.Now()
	if _, e = s.ActOnFollowUp(FollowUp{Project: p, Session: id, Version: x.Version, Revision: v.Config.Revision}); e != nil {
		t.Fatal(e)
	}
	v = wait(func(v AssistantView) bool { return len(v.Activity) >= 3 && v.Sessions[0].Phase == "待核实" })
	after, _ := s.Snapshot()
	if len(after.Sessions) != 1 || after.Sessions[0].Thread != before.Sessions[0].Thread || calls.Load() != 1 || len(after.Sessions[0].Messages) != 4 || after.Sessions[0].Messages[2].AssistantOrigin == "" {
		t.Fatal("receipt")
	}
	t.Log("confirmation and receipt", time.Since(start))
	if e = s.SetAssistantMode(p, "assist", v.Config.Revision); e != nil {
		t.Fatal(e)
	}
	Close(s)
	s, e = open(root, []string{exe})
	if e != nil {
		t.Fatal(e)
	}
	v, e = s.ReadProjectAssistant(p)
	if e != nil || v.Config.Mode != "assist" || len(v.Activity) != 3 || len(v.Sessions) != 1 || !v.Sessions[0].Followed {
		t.Fatal(e, v)
	}
}

// Use the same host projection for active, completed and restored sessions.
func TestAssistantObservedProject(t *testing.T) {
	s, e := open(t.TempDir(), nil)
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	useDefaultProject(t, s)
	p := s.projects[0].ID
	s.helpers[p] = &projectHelper{config: AssistantConfig{Enabled: true, ContextVersion: 1, Mode: "demand", Revision: 1}}
	for i := 1; i <= 7; i++ {
		s.mu.Lock()
		a := newSession()
		a.Session = Session{ID: uid(), ProjectID: p, Directory: s.directory, Title: fmt.Sprintf("任务 %d", i), Thread: uid(), State: "running", ExecutionID: uid(), Turn: uid()}
		a.Installation.Agent = "codex"
		s.sessions[a.ID] = a
		s.order = append(s.order, a.ID)
		m := Item{ID: uid(), ExecutionID: a.ExecutionID, Role: "user", Text: "核对任务", State: "complete", Turn: a.Turn}
		a.put(m)
		e = s.commit(a, &Command{Action: "new", ID: m.ID})
		s.mu.Unlock()
		if e != nil {
			t.Fatal(e)
		}
		v, err := s.ReadProjectAssistant(p)
		if err != nil || len(v.Sessions) != i || v.Busy || v.Sessions[0].Status != "run" {
			t.Fatal(v, err)
		}
	}
}
func TestAssistantVerifiedReport(t *testing.T) {
	a := newSession()
	a.ID = uid()
	a.Installation.Agent = "codex"
	a.ProjectID = uid()
	a.Thread = uid()
	id := uid()
	turn := uid()
	a.put(Item{ID: uid(), Role: "user", Text: "请运行 go test -json ./...", ExecutionID: uid()})
	a.put(Item{ID: uid(), Role: "user", AssistantOrigin: uid(), ExecutionID: id})
	output := "{\"Action\":\"start\",\"Package\":\"payment\"}\n"
	for k := 0; k < 4; k++ {
		output += fmt.Sprintf("{\"Action\":\"pass\",\"Package\":\"payment\",\"Test\":\"TestPayment%d\"}\n", k)
	}
	output += "{\"Action\":\"pass\",\"Package\":\"payment\"}"
	zero := 0
	a.ExecutionID = id
	a.Turn = turn
	a.merge(turn, nativeItem{ID: uid(), Type: "commandExecution", Command: "go test -json ./...", AggregatedOutput: output, Status: "completed", ExitCode: &zero}, true)
	result := ExecutionResult{Outcome: "completed", SessionID: a.ID, Thread: a.Thread, ProjectID: a.ProjectID, ExecutionID: id, Turns: []string{turn}, Messages: []string{a.Items[2].ID}}
	if got := a.assistantCheck(result); got != "验证通过 · 4 项通过，0 项失败，0 项跳过" {
		t.Fatal(got)
	}
}

func TestProjectAssistantActiveReview(t *testing.T) {
	s, p, _, calls := assistantFixture(t, func(_ string, _ int) object {
		return object{"findings": []object{
			{"kind": "gap", "text": "支付回调检查待核实", "refs": []int{1}},
			{"kind": "gap", "text": "缺少单元测试结果", "refs": []int{1}},
		}}
	})
	defer Close(s)
	exe := os.Getenv("ARGUS_TEST_CODEX")
	cfg := AssistantConfig{Enabled: true, ContextVersion: 1, Agent: "codex", Program: exe, Model: "gpt-5.4", Mode: "assist"}
	if _, e := s.SaveProjectWithAssistant(p, "", "订单系统", "orbit", cfg); e != nil {
		t.Fatal(e)
	}
	start := time.Now()
	sid, e := s.Dispatch(Command{Action: "new", ID: uid(), Program: exe, Agent: "codex", ProjectID: p, Directory: s.directory, Model: cfg.Model, Text: "检查支付回调并运行单元测试。"})
	if e != nil {
		t.Fatal(e)
	}
	for {
		v, e := s.ReadProjectAssistant(p)
		if e != nil || v.Problem != "" || time.Since(start) > 30*time.Second {
			t.Fatal(e, v.Problem)
		}
		if len(v.Activity) > 0 && !v.Busy {
			if len(v.Sessions) != 1 || v.Sessions[0].Suggestion != "支付回调检查待核实　•　缺少单元测试结果" || calls.Load() != 1 || !s.AssistantBadges()[p].Unread {
				t.Fatal(v)
			}
			t.Log("first turn through active review", time.Since(start), "analyses", calls.Load())
			if _, e = s.ActOnFollowUp(FollowUp{Project: p, Session: sid, Version: v.Sessions[0].Version, Revision: v.Config.Revision, Later: true}); e != nil {
				t.Fatal(e)
			}
			v, e = s.ReadProjectAssistant(p)
			snap, err := s.Snapshot()
			if err != nil || e != nil || !v.Sessions[0].Later || len(snap.Sessions) != 1 || len(snap.Sessions[0].Messages) != 2 {
				t.Fatal(e, err)
			}
			cfg = v.Config
			cfg.Enabled = false
			if _, e = s.SaveProjectWithAssistant(p, "", "订单系统", "orbit", cfg); e != nil {
				t.Fatal(e)
			}
			if len(s.AssistantBadges()) != 0 {
				t.Fatal("disabled assistant still visible")
			}
			return
		}
		time.Sleep(60 * time.Millisecond)
	}
}
