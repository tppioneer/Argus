package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

// Real ACP processes with loopback provider responses. The model receives
// the native workspace and tools, and reports back through the task binding.
func TestOpenCodeWorker(t *testing.T) {
	exe := os.Getenv("ARGUS_TEST_OPENCODE")
	if exe == "" {
		t.Skip("requires OpenCode")
	}
	root := t.TempDir()
	for _, k := range []string{"HOME", "USERPROFILE", "XDG_CACHE_HOME", "XDG_DATA_HOME", "XDG_STATE_HOME", "XDG_CONFIG_HOME"} {
		t.Setenv(k, filepath.Join(root, "profile"))
	}
	t.Setenv("PATH", filepath.Dir(exe)+string(os.PathListSeparator)+os.Getenv("PATH"))
	t.Setenv("LOCAL_ARGUS_KEY", "fixture")
	info := inspectOpenACP(context.Background(), agent.Installation{Agent: "opencode-acp", Path: exe})
	if !info.Features.Text {
		t.Fatal(info.Version, info.Tools, info.Reason)
	}
	workerChatScenario(t, root, exe, info)
}
func workerChatScenario(t *testing.T, root, exe string, info agent.Installation) {
	var calls atomic.Int32
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Tools []struct{ Function struct{ Name string } }
		}
		json.NewDecoder(r.Body).Decode(&req)
		n := int32(100)
		if len(req.Tools) > 0 {
			n = calls.Add(1)
		}
		w.Header().Set("Content-Type", "text/event-stream")
		delta := object{"role": "assistant", "content": "已收到常量检查任务，保留原工作区。"}
		reason := "stop"
		fmt.Fprintf(w, "data: %s\n\ndata: [DONE]\n\n", encode(object{"id": fmt.Sprint("resp", n), "object": "chat.completion.chunk", "model": "tiny", "created": 12345, "choices": []object{{"index": 0, "delta": delta, "finish_reason": reason}}, "usage": object{"prompt_tokens": 4, "completion_tokens": 2, "total_tokens": 6}}))
	}))
	defer srv.Close()
	workerACPScenario(t, root, exe, info, srv.URL)
}
func workerACPScenario(t *testing.T, root, exe string, info agent.Installation, providerURL string) {
	s, e := open(root, []string{})
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	if e = s.SavePreferences(AgentPreferences{OpenModel: "local/tiny"}); e != nil {
		t.Fatal(e)
	}
	if info.Agent == "opencode-acp" {
		s.prepareProvider = func(root string) {
			dir := filepath.Join(root, "config", "opencode")
			os.MkdirAll(dir, 0700)
			cfg := fmt.Sprintf(`{"enabled_providers":["local"],"provider":{"local":{"npm":"@ai-sdk/openai-compatible","name":"local","options":{"baseURL":"%s/v1","apiKey":"demo"},"models":{"tiny":{"name":"tiny"}}}}}`, providerURL)
			if openV2(info.Version) {
				cfg = fmt.Sprintf(`{"providers":{"local":{"env":["LOCAL_ARGUS_KEY"],"package":"@opencode/ai/providers/openai-compatible","settings":{"baseURL":"%s/v1"},"models":{"tiny":{"modelID":"tiny"}}}}}`, providerURL)
			}
			os.WriteFile(filepath.Join(dir, "opencode.json"), []byte(cfg), 0600)
		}
	}
	if err := os.WriteFile(filepath.Join(s.directory, "calc.go"), []byte("package calc\nconst answer = 1\n"), 0600); err != nil {
		t.Fatal(err)
	}
	for _, args := range [][]string{{"init", "-b", "main"}, {"add", "calc.go"}, {"-c", "user.name=Argus", "-c", "user.email=argus@example.invalid", "commit", "-m", "base"}} {
		if _, e = gitAt(s.directory, args...); e != nil {
			t.Fatal(e)
		}
	}
	pid := useDefaultProject(t, s).ID
	bot := ProjectBot{NativeGroup: true, ID: uid(), ProjectID: pid, Name: "修复"}
	if _, e = s.db.Exec("INSERT INTO project_bots VALUES(?,?,1,?)", bot.ID, pid, string(encode(bot))); e != nil {
		t.Fatal(e)
	}
	b := Batch{Contract: 1, ID: uid(), BotID: bot.ID, ProjectID: pid, Worker: info.Agent, Program: exe, State: "review", Version: 1, Sources: []string{"常量修改"}, Tasks: []Task{{ID: uid(), Branch: "fix/answer", Sources: []int{1}, Checks: []string{"Go 语法"}, Title: "常量修正", State: "candidate"}}}
	if e = s.saveBatch(&b); e != nil {
		t.Fatal(e)
	}
	mode := "verify"
	b, e = s.ApprovePlan(Approval{BatchID: b.ID, Revision: b.Revision, Mode: mode})
	if e != nil {
		t.Fatal(e)
	}
	if _, e = s.ControlBatch(BatchAction{BatchID: b.ID, Revision: b.Revision, Action: "start"}); e != nil {
		t.Fatal(e)
	}
	for end := time.Now().Add(65 * time.Second); ; time.Sleep(80 * time.Millisecond) {
		list, err := s.BotBatches(bot.ID)
		if err != nil {
			t.Fatal(err)
		}
		current := list[0]
		task := current.Tasks[0]

		if task.ResultID != "" && !task.reviewing() {
			if task.Review == nil || !task.Review.Native || task.Workspace == "" || samePath(task.Workspace, s.directory) || task.Context == nil || task.Context.Thread == "" || task.Capabilities == nil || !task.Capabilities.Write {
				t.Fatal(task.State, task.Summary, current.Notice)
			}
			if data, err := os.ReadFile(filepath.Join(task.Workspace, "calc.go")); err != nil || !strings.Contains(string(data), "const answer") {
				t.Fatal("missing native checkout", err)
			}
			t.Log(info.Agent, info.Version, "native worktree and receipt", task.Review.Effective)
			return
		}
		if current.State == "paused" || time.Now().After(end) {
			t.Fatal(current.State, task.State, task.Summary, current.Notice)
		}
	}
}
func TestDshWorker(t *testing.T) {
	bin := os.Getenv("ARGUS_TEST_DSH_BIN")
	if bin == "" {
		t.Skip("requires official DSH installation")
	}
	root := t.TempDir()
	t.Setenv("PATH", bin+string(os.PathListSeparator)+os.Getenv("PATH"))
	exe := filepath.Join(bin, "..", "@deepseek-ai", "dsh", "lib", "bin.js")
	frame, e := os.ReadFile("testdata/dsh.sse")
	if e != nil {
		t.Fatal(e)
	}

	t.Setenv("DSH_HOME", filepath.Join(root, "profile"))
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/event-stream")
		fmt.Fprintln(w, string(frame))
	}))
	defer srv.Close()
	t.Setenv("DEEPSEEK_API_KEY", "local-only")
	t.Setenv("DEEPSEEK_BASE_URL", srv.URL)
	info := inspectDSH(context.Background(), agent.Installation{Agent: "dsh", Path: exe})
	if !info.Features.Text {
		t.Fatal(info.Version, info.Tools, info.Reason)
	}
	workerACPScenario(t, root, exe, info, srv.URL)
}
