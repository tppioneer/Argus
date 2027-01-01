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

// Both generations run their own ACP client and call the transient MCP
// server. Only the provider response is simulated.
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
	if !info.Features.WorkerTools {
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
		delta := object{"role": "assistant", "content": "已更新常量并检查语法。"}
		reason := "stop"
		if n <= 5 || n == 7 {
			if n == 7 {
				n = 6
			}
			tool := []string{"repo_search", "repo_read", "repo_edit", "repo_edit", "repo_check", "repo_read"}[n-1]
			args := []object{{"query": "answer"}, {"path": "calc.go"}, {"path": "calc.go", "before": "answer = 1", "after": "answer = 2"}, {"path": "notes.txt", "after": "answer = 2", "before": ""}, {"path": "calc.go"}, {"path": "notes.txt"}}[n-1]
			var names []string
			for _, it := range req.Tools {
				name := it.Function.Name
				names = append(names, name)
				input := args
				if name == "execute" && openV2(info.Version) {
					// OpenCode 2 advertises the MCP namespace through Code Mode when
					// the user's native configuration includes the full tool catalog.
					input = object{"code": "return await tools.argus." + tool + "(" + string(encode(args)) + ")"}
				} else if !strings.HasSuffix(name, tool) {
					continue
				}
				reason = "tool_calls"
				delta = object{"role": "assistant", "tool_calls": []object{{"index": 0, "id": fmt.Sprint("tool_", n), "type": "function", "function": object{"name": name, "arguments": string(encode(input))}}}}
				break
			}
			if n == 1 || reason == "stop" {
				t.Log("offered", names)
			}
		}
		fmt.Fprintf(w, "data: %s\n\ndata: [DONE]\n\n", encode(object{"id": fmt.Sprint("resp", n), "object": "chat.completion.chunk", "model": "tiny", "created": 12345, "choices": []object{{"index": 0, "delta": delta, "finish_reason": reason}}, "usage": object{"prompt_tokens": 4, "completion_tokens": 2, "total_tokens": 6}}))
	}))
	defer srv.Close()
	if info.Agent == "zcode" {
		path := filepath.Join(root, ".argus", "zcode", ".zcode", "v2", "provider_config.json")
		if e := os.MkdirAll(filepath.Dir(path), 0700); e != nil {
			t.Fatal(e)
		}
		cfg, e := os.ReadFile("testdata/zcode-provider.json")
		if e != nil {
			t.Fatal(e)
		}
		if e = os.WriteFile(path, []byte(strings.ReplaceAll(string(cfg), "http://127.0.0.1:19765", srv.URL)), 0600); e != nil {
			t.Fatal(e)
		}
		info = inspectZ(context.Background(), info)
		if !info.Features.WorkerTools {
			t.Fatal(info.Reason)
		}
	}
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
	if info.Agent == "agy" {
		prepareAgyWorkerPeer(s)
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
	if info.Agent == "agy" {
		mode = "read"
	}
	b, e = s.ApprovePlan(Approval{BatchID: b.ID, Revision: b.Revision, Mode: mode})
	if e != nil {
		t.Fatal(e)
	}
	if _, e = s.ControlBatch(BatchAction{BatchID: b.ID, Revision: b.Revision, Action: "start"}); e != nil {
		t.Fatal(e)
	}
	var thread string
	for end := time.Now().Add(65 * time.Second); ; time.Sleep(80 * time.Millisecond) {
		list, err := s.BotBatches(bot.ID)
		if err != nil {
			t.Fatal(err)
		}
		current := list[0]
		task := current.Tasks[0]
		if info.Agent == "zcode" || info.Agent == "opencode-acp" {
			snap, _ := s.Snapshot()
			for _, v := range snap.Sessions {
				if v.ID != task.SessionID {
					continue
				}
				for _, d := range v.Decisions {
					if d.Permission && d.State == "pending" {
						choice := ""
						for _, o := range d.Questions[0].Options {
							if strings.HasPrefix(o.Description, "allow_once") {
								choice = o.Label
							}
						}
						if choice == "" || !strings.Contains(d.Origin, bot.Name) {
							t.Fatal("missing worker prompt")
						}
						t.Log("worker permission", choice)
						_, e = s.ResolveDecision(Resolution{ID: uid(), Session: v.ID, ExecutionID: d.ExecutionID, RequestID: d.ID, Scope: d.Scope, Revision: d.Revision, Answers: map[string]string{"permission": choice}})
						if e != nil {
							t.Fatal(e)
						}
					}
				}
			}
		}
		if task.ResultID != "" || current.State == "paused" || time.Now().After(end) {
			if info.Agent == "agy" {
				if task.State != "analyzed" || len(task.Evidence) != 1 || task.Evidence[0].Tool != "repo_read" || task.Evidence[0].Path != "calc.go" {
					t.Fatal(task.State, current.Notice, task.Summary)
				}
				return
			}
			data, _ := os.ReadFile(filepath.Join(task.Workspace, "calc.go"))
			if thread != "" {
				if task.Context.Thread != thread || len(task.Evidence) != 6 || task.Evidence[5].Path != "notes.txt" {
					t.Fatal("resume", current.State, task.State, len(task.Evidence))
				}
				if info.Agent == "opencode-acp" && info.Version == "1.19.6" {
					s.mu.Lock()
					member := s.sessions[task.SessionID].Session
					s.mu.Unlock()
					if member.GroupState != "parent" || member.GroupContainer == "" || member.Thread != thread {
						t.Fatal(member.GroupState, member.Version, member.GroupEnabled)
					}
				}
				t.Log(info.Version, info.Agent, "→ worker MCP → two files → resumed", thread)
				return
			}
			if len(task.Evidence) != 5 || task.Evidence[4].Check != "go/parse" || !strings.Contains(string(data), "answer = 2") {
				t.Fatal(info.Version, current.State, current.Notice, task.State, task.Summary, len(task.Evidence))
			}
			thread = task.Context.Thread
			if _, e = s.Dispatch(Command{ID: uid(), Agent: info.Agent, Program: exe, ProjectID: pid, Directory: s.directory, Session: task.SessionID, Action: "send", Text: "再核实一下说明文件"}); e != nil {
				t.Fatal(e)
			}
		}
	}
}

func TestZCodeWorker(t *testing.T) {
	exe := os.Getenv("ARGUS_TEST_ZCODE")
	if exe == "" {
		t.Skip("requires ZCode")
	}
	root := t.TempDir()
	t.Setenv("HOME", root)
	t.Setenv("USERPROFILE", root)
	t.Setenv("PATH", filepath.Dir(exe)+string(os.PathListSeparator)+os.Getenv("PATH"))
	t.Setenv("HTTP_PROXY", "http://127.0.0.1:1")
	t.Setenv("HTTPS_PROXY", "http://127.0.0.1:1")
	t.Setenv("NO_PROXY", "127.0.0.1,localhost")
	workerChatScenario(t, root, exe, agent.Installation{Agent: "zcode", Path: exe})
}
