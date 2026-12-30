package live

import (
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// Both official CLIs talk only to local fixtures. The host writes two real
// worktrees, runs both test commands and commits only the selected branch.
func TestParallelProposals(t *testing.T) {
	exe, bin := os.Getenv("ARGUS_TEST_OPENCODE"), os.Getenv("ARGUS_TEST_DSH_BIN")
	if exe == "" || bin == "" {
		t.Skip("requires both local CLIs")
	}
	root := t.TempDir()
	for _, k := range []string{"HOME", "USERPROFILE", "XDG_CACHE_HOME", "XDG_DATA_HOME", "XDG_STATE_HOME"} {
		t.Setenv(k, root)
	}
	t.Setenv("PATH", strings.Join([]string{bin, filepath.Dir(exe), os.Getenv("PATH")}, string(os.PathListSeparator)))
	frame, err := os.ReadFile("testdata/dsh.sse")
	if err != nil {
		t.Fatal(err)
	}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		data, _ := io.ReadAll(r.Body)
		dsh := strings.Contains(r.URL.Path, "messages")
		reply := "证据：两个用例均使用旧值\n可能原因：返回了固定常量\n验证办法：分别运行对应求和测试\n分析状态：已分析"
		if strings.Contains(string(data), "exactly one JSON object") {
			number := "2"
			if dsh {
				number = "3"
			}
			reply = string(encode(object{"content": "module.exports = " + number + "\n", "summary": "sum", "verification": "node --test"}))
		}
		if strings.Contains(string(data), "git fetch") || strings.Contains(string(data), "提交说明") {
			reply = "fix: update sum"
		}
		w.Header().Set("Content-Type", "text/event-stream")
		if dsh {
			fmt.Fprintln(w, strings.Replace(string(frame), `"hello dsh"`, string(encode(reply)), 1))
			return
		}
		fmt.Fprintf(w, `data: {"id":"fixture","object":"chat.completion.chunk","model":"tiny","created":12345,"choices":[{"index":0,"delta":{"role":"assistant","content":%s},"finish_reason":"stop"}],"usage":{"prompt_tokens":4,"completion_tokens":2,"total_tokens":6}}`, encode(reply))
		fmt.Fprint(w, "\n\ndata: [DONE]\n\n")
	}))
	defer srv.Close()
	t.Setenv("DEEPSEEK_API_KEY", "local-only")
	t.Setenv("DEEPSEEK_BASE_URL", srv.URL)
	s, e := open(root, []string{})
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	if e = s.SavePreferences(AgentPreferences{OpenModel: "local/tiny"}); e != nil {
		t.Fatal(e)
	}
	s.prepareProvider = func(root string) {
		dir := filepath.Join(root, "config", "opencode")
		os.MkdirAll(dir, 0700)
		cfg := fmt.Sprintf(`{"enabled_providers":["local"],"provider":{"local":{"npm":"@ai-sdk/openai-compatible","name":"local","options":{"baseURL":"%s/v1","apiKey":"demo"},"models":{"tiny":{"name":"tiny"}}}}}`, srv.URL)
		os.WriteFile(filepath.Join(dir, "opencode.json"), []byte(cfg), 0600)
	}
	repo := s.directory
	git := func(args ...string) string {
		v, e := gitAt(repo, args...)
		if e != nil {
			t.Fatal(e)
		}
		return v
	}
	git("init", "-b", "main")
	git("config", "core.autocrlf", "true")
	git("config", "user.email", "argus@example.invalid")
	git("config", "user.name", "Argus")
	os.WriteFile(filepath.Join(repo, "sum.js"), []byte("module.exports = 1\n"), 0600)
	if e := os.WriteFile(filepath.Join(repo, "sum.test.js"), []byte(`require("node:test")("sum updated",()=>require("node:assert").ok(require("./sum.js")>1))`), 0600); e != nil {
		t.Fatal(e)
	}
	git("add", "sum.js", "sum.test.js")
	git("commit", "-m", "base")
	base := git("rev-parse", "HEAD")
	remote := filepath.Join(root, "origin.git")
	git("init", "--bare", remote)
	git("remote", "add", "origin", remote)
	git("push", "origin", "HEAD:refs/heads/main")
	git("config", "alias.mr", "!echo https://example.invalid/merge_requests/1051")
	pid := useDefaultProject(t, s).ID
	bot := ProjectBot{ID: uid(), ProjectID: pid, Limit: 3, Name: "two"}
	if _, e = s.db.Exec("INSERT INTO project_bots VALUES(?,?,1,?)", bot.ID, pid, string(encode(bot))); e != nil {
		t.Fatal(e)
	}
	b := Batch{ID: uid(), BotID: bot.ID, ProjectID: pid, Worker: "opencode-acp", Program: exe, State: "review", Version: 1, Sources: []string{"sum A", "sum B"}}
	for i := 0; i < 2; i++ {
		b.Tasks = append(b.Tasks, Task{ID: uid(), Branch: fmt.Sprintf("fix/argus-%d", i), Sources: []int{i + 1}, Checks: []string{"sum"}, Title: "review", State: "candidate"})
	}
	if e = s.saveBatch(&b); e != nil {
		t.Fatal(e)
	}
	b, e = s.ApprovePlan(Approval{BatchID: b.ID, Revision: b.Revision, Mode: "verify", Workers: map[string]string{b.Tasks[1].ID: "dsh"}})
	if e != nil {
		t.Fatal(e)
	}
	if _, e = s.ControlBatch(BatchAction{BatchID: b.ID, Revision: b.Revision, Action: "start"}); e != nil {
		t.Fatal(e)
	}
	var ids []string
	for end := time.Now().Add(50 * time.Second); ; {
		rows, err := s.BotBatches(bot.ID)
		if err != nil {
			t.Fatal(err)
		}
		pair := rows[0]
		if pair.State == "done" {
			for _, task := range pair.Tasks {
				if task.State != "analyzed" || !task.hasReceipt() {
					t.Fatal("analysis before modification", task.Agent, task.State, task.Summary)
				}
			}
			ids = []string{pair.Tasks[0].SessionID, pair.Tasks[1].SessionID}
			break
		}
		if time.Now().After(end) || pair.State == "paused" {
			t.Fatal(pair.State, pair.Notice)
		}
		time.Sleep(50 * time.Millisecond)
	}
	wait := func(id, state string) View {
		for end := time.Now().Add(50 * time.Second); ; {
			snap, e := s.Snapshot()
			if e != nil {
				t.Fatal(e)
			}
			for _, v := range snap.Sessions {
				if v.ID == id {
					if v.State == state && (state != "shipped" || v.Ship != nil) || state == "shipped" && v.Ship != nil && v.Ship.Stage != "prompt" && v.Ship.Stage != "git" {
						return v
					}
					if time.Now().After(end) || v.State == "offline" || state == "review" && v.State == "ready" {
						t.Fatal(state, v.State, v.Notice, v.Changes)
					}
				}
			}
			time.Sleep(75 * time.Millisecond)
		}
	}
	for _, id := range ids {
		a := wait(id, "ready")
		if _, e = s.Dispatch(Command{ID: uid(), Program: a.Program, Session: id, Agent: a.Installation.Agent, Text: "fix", EditPath: "sum.js", Action: "send", Directory: repo, ProjectID: pid}); e != nil {
			t.Fatal(e)
		}
	}
	for _, op := range []string{"approve", "run"} {
		for _, id := range ids {
			a := wait(id, "review")
			d := a.Decisions[len(a.Decisions)-1]
			if _, e = s.ResolveDecision(Resolution{ID: uid(), Session: id, ExecutionID: a.ExecutionID, Scope: d.Scope, Revision: d.Revision, RequestID: d.ID, Answers: map[string]string{"action": op}}); e != nil {
				t.Fatal(op, e)
			}
		}
	}
	for i, id := range ids {
		a := wait(id, "ready")
		x := a.Changes[0]
		out, _ := os.ReadFile(filepath.Join(a.Workspace, "sum.js"))
		if a.Workspace == "" || x.State != "verified" || x.Commit != base || string(out) != fmt.Sprintf("module.exports = %d\n", i+2) || x.Exit == nil || *x.Exit != 0 {
			t.Fatal(x.State, x.Output)
		}
		t.Log(a.Installation.Agent, a.TaskBranch, x.State)
	}
	row, e := s.GitPreview(ids[0])
	if e != nil {
		t.Fatal(e)
	}
	if e = s.SubmitGit(GitRequest{Session: ids[0], Token: row.Token, Plan: GitPlan{Method: "commit"}}); e != nil {
		t.Fatal(e)
	}
	shipped := wait(ids[0], "shipped")
	if shipped.Ship.Commit == "" || git("rev-parse", "fix/argus-1") != base || git("rev-parse", "HEAD") != base {
		t.Fatal(shipped.Ship.Note)
	}
	row, e = s.GitPreview(ids[0])
	if e != nil || row.Owned != 0 {
		t.Fatal("follow-up", e)
	}
	if e = s.SubmitGit(GitRequest{Session: ids[0], Token: row.Token, Plan: GitPlan{Method: "mr", Target: "main"}}); e != nil {
		t.Fatal(e)
	}
	delivered := wait(ids[0], "shipped")
	if delivered.Ship.Commit != shipped.Ship.Commit || delivered.Ship.MR != "https://example.invalid/merge_requests/1051" || git("rev-parse", "fix/argus-1") != base || !strings.HasPrefix(git("ls-remote", "origin", "refs/heads/fix/argus-0"), shipped.Ship.Commit+"\t") {
		t.Fatal(delivered.Ship)
	}
	t.Log("same selected commit pushed and MR receipt recorded")
}
