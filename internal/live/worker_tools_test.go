package live

import (
	"context"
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

// The official App Server drives item/tool/call against a loopback Responses
// fixture. The checkout, tool calls, writes and SQLite evidence are real.
func TestCodexWorkerTools(t *testing.T) {
	codexWorkerScenario(t, "", true)
}
func TestCodexOrganizeWorker(t *testing.T) {
	codexWorkerScenario(t, "", false)
}
func TestCodexWorkerDelivery(t *testing.T) {
	image := os.Getenv("ARGUS_TEST_CHECK_IMAGE")
	if image == "" {
		t.Skip("requires local verification fixture")
	}
	saved := checkProfiles["go"]
	defer func() { checkProfiles["go"] = saved }()
	checkProfiles["go"] = [2]string{image, `/bin/sh -c 'read pkg && read answer && test "$answer" = "const answer = 2"' < calc.go`}
	codexWorkerScenario(t, image, true)
}
func codexWorkerScenario(t *testing.T, image string, automatic bool) {
	exe := os.Getenv("ARGUS_TEST_CODEX")
	if exe == "" {
		t.Skip("requires Codex CLI")
	}
	home := t.TempDir()
	t.Setenv("CODEX_HOME", home)
	t.Setenv("OPENAI_API_KEY", "")
	t.Setenv("CODEX_API_KEY", "")
	var calls atomic.Int32
	model := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		if !strings.HasSuffix(r.URL.Path, "/responses") {
			http.NotFound(w, r)
			return
		}
		n := calls.Add(1)
		tool, msg := "", ""
		var args object
		if n <= 4 {
			tool = []string{"repo_search", "repo_read", "repo_edit", "repo_check"}[n-1]
			if !strings.Contains(string(body), tool) {
				t.Error("missing tool", tool)
			}
			args = []object{{"query": "answer"}, {"path": "calc.go"}, {"path": "calc.go", "before": "answer = 1", "after": "answer = 2"}, {"path": "calc.go"}}[n-1]
		} else {
			msg = "证据：calc.go 已修改\n可能原因：常量值有误\n验证办法：已检查 Go 语法，未运行测试\n分析状态：已分析"
			if n > 5 {
				msg = "fix: update answer"
			}
			if strings.Contains(string(body), "ARGUS_EVIDENCE_V1") {
				msg = `{"findings":[{"kind":"fact","text":"已完成验证","refs":[1]}]}`
			}
		}
		emitWorkerReply(w, n, tool, args, msg)
	}))
	defer model.Close()
	cfg := fmt.Sprintf("model = \"gpt-5.4\"\nmodel_provider = \"local_fixture\"\n[model_providers.local_fixture]\nname = \"Argus\"\nbase_url = %q\nwire_api = \"responses\"\n", model.URL+"/v1")
	if err := os.WriteFile(filepath.Join(home, "config.toml"), []byte(cfg), 0600); err != nil {
		t.Fatal(err)
	}
	root := t.TempDir()
	s, err := open(root, []string{exe})
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		if s != nil {
			Close(s)
		}
	}()
	src := "package calc\nconst answer = 1\n"
	if err = os.WriteFile(filepath.Join(s.directory, "calc.go"), []byte(src), 0600); err != nil {
		t.Fatal(err)
	}
	for _, args := range [][]string{{"init", "-b", "main"}, {"add", "calc.go"}, {"-c", "user.name=Argus", "-c", "user.email=argus@example.invalid", "commit", "-m", "base"}} {
		if _, err = gitAt(s.directory, args...); err != nil {
			t.Fatal(err)
		}
	}
	if image != "" {
		if err = os.WriteFile(filepath.Join(s.directory, "go.mod"), []byte("module calc\n"), 0600); err != nil {
			t.Fatal(err)
		}
		for _, args := range [][]string{{"config", "user.name", "Argus"}, {"config", "user.email", "argus@example.invalid"}, {"add", "go.mod"}, {"commit", "-m", "fixture"}, {"init", "--bare", filepath.Join(root, "remote.git")}, {"remote", "add", "origin", filepath.Join(root, "remote.git")}, {"push", "origin", "main"}} {
			if _, err = gitAt(s.directory, args...); err != nil {
				t.Fatal(err)
			}
		}
	}
	bot := ProjectBot{NativeGroup: automatic, ID: uid(), Name: "修复", ProjectID: useDefaultProject(t, s).ID, Program: exe, Revision: 1}
	if _, err = s.db.Exec("INSERT INTO project_bots VALUES(?,?,?,?)", bot.ID, bot.ProjectID, 1, string(encode(bot))); err != nil {
		t.Fatal(err)
	}
	topic, err := s.OpenBotConversation(bot.ID)
	if err != nil {
		t.Fatal(err)
	}
	b, _, err := s.preparePlan(PlanIntent{ID: uid(), ConversationID: topic.ID, BotID: bot.ID, Text: "修改 104821 的常量并检查"})
	if err != nil {
		t.Fatal(err)
	}
	if !b.acceptPlan(string(encode(object{"Tasks": []Task{{Title: "常量校正", Reason: "返回值", Sources: []int{1}, Checks: []string{"Go 语法"}}}}))) {
		t.Fatal("plan")
	}
	if err = s.saveBatch(&b); err != nil {
		t.Fatal(err)
	}
	approval := Approval{BatchID: b.ID, Revision: b.Revision, Mode: "verify", Start: true}
	if image != "" {
		scope, e := s.PlanDelivery(b.ID, b.Revision)
		if e != nil {
			t.Fatal(e)
		}
		approval.Mode = "push"
		approval.Scope = scope.Token
	}
	if b, err = s.ApprovePlan(approval); err != nil {
		t.Fatal(err)
	}
	if b.State != "running" {
		t.Fatal(b.State)
	}
	for until := time.Now().Add(35 * time.Second); ; time.Sleep(30 * time.Millisecond) {
		rows, e := s.BotBatches(bot.ID)
		if e != nil {
			t.Fatal(e)
		}
		task := rows[0].Tasks[0]
		if image != "" && task.ResultID != "" && !task.reviewing() {
			v := task.Review
			if v == nil || v.Delivery != "done" || v.Commit == "" || len(v.Attempts) != 1 || v.Validation != "passed" || v.Version != 3 || v.Push != task.Branch || rows[0].State != "done" {
				t.Fatalf("%s %s %+v", task.State, task.Summary, v)
			}
			actual, e := gitAt(s.directory, "ls-remote", "origin", "refs/heads/"+task.Branch)
			if e != nil || !strings.HasPrefix(actual, v.Commit+"\t") {
				t.Fatal(actual, e)
			}
			var n int
			if e = s.db.QueryRow("SELECT count(*) FROM bot_wakes WHERE batch=? AND condition='results'", b.ID).Scan(&n); e != nil || n != 1 {
				t.Fatal(n, e)
			}
			Close(s)
			s, e = open(root, []string{exe})
			if e != nil {
				t.Fatal(e)
			}
			stored, e := s.BotBatches(bot.ID)
			if e != nil || stored[0].Tasks[0].receiptKey() != task.receiptKey() {
				t.Fatal(e)
			}
			s.mu.Lock()
			card := s.sessions[task.SessionID].boardCard("worker", bot.ProjectID, task.Title, 0, true)
			s.mu.Unlock()
			if card.Group != "done" || card.Phase != "已推送" {
				t.Fatal(card.Group, card.Phase)
			}
			t.Log("one automatic verification, remote push, one result wake and restart", v.Commit)
			return
		}
		if image == "" && task.ResultID != "" {
			s.mu.Lock()
			facts := s.sessions[task.SessionID].WorkerFacts
			member := s.sessions[task.SessionID].Session
			s.mu.Unlock()
			Close(s)
			s, err = open(root, []string{exe})
			if err != nil {
				t.Fatal(err)
			}
			s.mu.Lock()
			stored := s.sessions[member.ID].Session
			s.mu.Unlock()
			if stored.Thread != member.Thread || stored.GroupContainer != member.GroupContainer || stored.BotOwner != bot.ID {
				t.Fatal("worker binding changed on restart")
			}
			member = stored
			if !automatic {
				updated, e := s.setBotGrouping(bot.ID, bot.Revision, true)
				if e != nil {
					t.Fatal(e)
				}
				preview, e := s.PreviewBotGrouping(bot.ID, updated.Revision, member.ID)
				if e != nil {
					t.Fatal(e, member.State, member.GroupState)
				}
				if e = s.ApplyBotGrouping(bot.ID, updated.Revision, member.ID, preview.Token); e != nil {
					t.Fatal(e)
				}
				s.mu.Lock()
				member = s.sessions[member.ID].Session
				s.mu.Unlock()
				if member.Thread != preview.Thread || member.Thread != task.Context.Thread {
					t.Fatal("thread changed")
				}
			}
			if member.GroupState != "project" || member.Thread == "" || member.GroupContainer == "" {
				t.Fatal(member.GroupState, member.Installation.Features.BotProjects, member.Installation.Version)
			}
			data, _ := os.ReadFile(filepath.Join(task.Workspace, "calc.go"))
			original, _ := os.ReadFile(filepath.Join(s.directory, "calc.go"))
			if len(facts) != 4 || facts[3].Check != "go/parse" || !strings.Contains(string(data), "answer = 2") || !strings.Contains(string(original), "answer = 1") {
				t.Fatal("execution", task.State, task.Summary, calls.Load(), facts)
			}
			ctx, cancel := context.WithTimeout(t.Context(), 20*time.Second)
			defer cancel()
			err = withCodexHistory(ctx, member.Installation, Project{Directory: task.Workspace}, func(call codexRPC, _, profile string) error {
				req := (&session{Session: member}).threadCall(nil)
				var resumed result
				if profile != member.Profile || req.method != "thread/resume" || req.params["projectId"] != nil || !call("resume", req.method, req.params, &resumed) || resumed.Thread.ID != member.Thread || resumed.Thread.ProjectID != member.GroupContainer || !samePath(resumed.Thread.Cwd, task.Workspace) {
					return fmt.Errorf("resume checks profile=%t thread=%t project=%t cwd=%t", profile == member.Profile, resumed.Thread.ID == member.Thread, resumed.Thread.ProjectID == member.GroupContainer, samePath(resumed.Thread.Cwd, task.Workspace))
				}
				return nil
			})
			if err != nil {
				t.Fatal("resume original grouped worker", err)
			}
			t.Log("App Server search, read, edit, Go syntax and original project/thread resume verified", task.Context.ExecutionID)
			break
		}
		if time.Now().After(until) {
			t.Fatal(task.State, rows[0].Notice, calls.Load(), task.Review)
		}
	}
}

func emitWorkerReply(w http.ResponseWriter, n int32, tool string, args object, msg string) {
	w.Header().Set("Content-Type", "text/event-stream")
	emit := func(name string, data object) {
		data["type"] = name
		fmt.Fprintf(w, "event: %s\ndata: %s\n\n", name, encode(data))
	}
	resp := object{"id": fmt.Sprint("resp_", n), "status": "in_progress", "output": []object{}}
	emit("response.created", object{"response": resp})
	item := object{}
	if tool != "" {
		item = object{"type": "function_call", "name": tool, "call_id": fmt.Sprint("call_", n), "arguments": string(encode(args))}
	} else {
		item = object{"type": "message", "role": "assistant", "id": "msg_5", "content": []object{}}
		emit("response.output_item.added", object{"output_index": 0, "item": item})
		emit("response.output_text.delta", object{"item_id": "msg_5", "output_index": 0, "content_index": 0, "delta": msg})
		item["content"] = []object{{"type": "output_text", "text": msg}}
	}
	emit("response.output_item.done", object{"output_index": 0, "item": item})
	resp["output"] = []object{item}
	resp["status"] = "completed"
	emit("response.completed", object{"response": resp})
}
