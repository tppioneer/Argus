package live

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"sync"
	"testing"
	"time"
)

// Inject structured discoveries and worker results, then exercise the real
// claim, Git, isolated check and review paths against disposable services.
func TestWorkEndToEndFixture(t *testing.T) {
	check := func(e error) {
		t.Helper()
		if e != nil {
			t.Fatal(e)
		}
	}
	start := time.Now()
	var lock sync.Mutex
	count, reads := 0, 0
	var response replyWork
	tools := map[string]object{}
	for _, key := range []string{"create", "read"} {
		spec := tool(key, "Review replies", object{})
		spec["_meta"] = object{"argus/action": "review.reply." + key}
		spec["annotations"] = object{"readOnlyHint": key == "read", "idempotentHint": true}
		tools[key] = spec
	}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		serveTools(w, r, tools, &lock, func(key string, raw json.RawMessage) (object, error) {
			if key == "create" {
				count++
				if e := json.Unmarshal(raw, &response); e != nil {
					return nil, e
				}
			} else {
				reads++
			}
			var out object
			if err := json.Unmarshal(encode(response), &out); err != nil {
				return nil, err
			}
			return out, nil
		})
	}))
	defer server.Close()
	home := t.TempDir()
	t.Setenv("CODEX_HOME", home)
	check(os.WriteFile(filepath.Join(home, "config.toml"), []byte(fmt.Sprintf("[mcp_servers.fixture]\nurl=%q\n", server.URL)), 0600))
	s, e := open(t.TempDir(), nil)
	check(e)
	defer Close(s)
	p := useDefaultProject(t, s)
	bot := ProjectBot{ID: uid(), ProjectID: p.ID, Revision: 1, Name: "巡检", Limit: 3}
	_, e = s.db.Exec("INSERT INTO project_bots VALUES(?,?,1,?)", bot.ID, p.ID, string(encode(bot)))
	check(e)
	topic, e := s.OpenBotConversation(bot.ID)
	check(e)
	git := func(at string, args ...string) string { v, e := gitAt(at, args...); check(e); return v }
	d := p.Directory
	git(d, "init", "-b", "main")
	git(d, "config", "user.name", "Argus")
	git(d, "config", "user.email", "argus@example.invalid")
	git(d, "config", "alias.mr", "!echo https://example.invalid/mr/42")
	git(d, "commit", "--allow-empty", "-m", "base")
	remote := t.TempDir()
	git(d, "init", "--bare", remote)
	git(d, "remote", "add", "origin", remote)
	git(d, "push", "origin", "main")
	src := sourcesForBot(bot)["fixture"]
	peer, e := connectBotSource(context.Background(), src)
	check(e)
	catalog, allowed, reply, readback := catalogIdentity(src, peer)
	peer.close()
	origin, _ := remoteInfo(d)
	scope := WorkScope{Key: uid(), Worker: "codex", Account: "fixture", Origin: origin, Repository: digest(encode([]string{p.ID, p.key, d})), Catalog: catalog, Reply: reply, Readback: readback, Readers: allowed, WorkConfig: WorkConfig{Server: "fixture", Source: src.Source, Branch: "main", Minutes: 15, Level: "mr"}}
	s.mu.Lock()
	tx, e := s.db.Begin()
	check(e)
	check(storeWork(tx, bot.ID, topic.ID, 1, scope))
	check(tx.Commit())
	run := func(items ...workFact) {
		v, e := workView(s.db, bot.ID)
		check(e)
		c := workCheck{ID: uid(), Bot: bot.ID, Project: p, WorkView: v}
		_, e = c.begin(s.db, time.Now().UnixMilli())
		check(e)
		n, e := c.finish(s.db, items)
		check(e)
		t.Log("observed", len(items), "changed", n)
	}
	defer s.mu.Unlock()
	run()
	run(workFact{Resource: "25761008", Version: "1", Action: "claim", Summary: "核对两份文件", Proof: uid(), Mode: "mr"})
	var id string
	check(s.db.QueryRow("SELECT batch FROM bot_ownership WHERE bot=?", bot.ID).Scan(&id))
	b, e := batchFrom(s.db, id)
	check(e)
	tree := filepath.Join(t.TempDir(), "task")
	branch := b.Tasks[0].Branch
	git(d, "worktree", "add", "-b", branch, tree, b.Baseline)
	a := newSession()
	a.ID = uid()
	a.State = "ready"
	a.ProjectID = p.ID
	a.TaskID = b.Tasks[0].ID
	a.BatchID = b.ID
	a.Workspace = tree
	a.TreeKey = identity(tree)
	a.Directory = d
	a.TaskBranch = branch
	a.WorkerAccess = b.Tasks[0].Mandate.ID
	a.Isolated = true
	s.sessions[a.ID] = a
	// Simulate the external worker on a real, disposable remote.
	deliver := func(body string) string {
		check(os.WriteFile(filepath.Join(tree, "answer.txt"), []byte(body), 0600))
		git(tree, "add", "answer.txt")
		git(tree, "commit", "-m", "fix: answer")
		git(tree, "push", "origin", branch)
		return git(tree, "rev-parse", "HEAD")
	}
	exec := uid()
	receipt := GitReceipt{Commit: deliver("42"), MR: git(tree, "mr")}
	task := &b.Tasks[0]
	task.SessionID = a.ID
	task.Workspace = tree
	task.ExecutionID = exec
	task.State = "running"
	task.Attempt = b.attempt(*task)
	a.ExecutionID = exec
	a.Turn = uid()
	a.State = "running"
	check(s.saveBatch(&b))
	q := &Decision{ID: uid(), Kind: "question", Blocking: true, State: "pending", ExecutionID: exec, Turn: a.Turn, Questions: []Question{{Question: "请确认 MR 目标分支"}}}
	f := s.factRequest(a, q)
	if f == nil || f.Facts["targetBranch"] != "main" || f.Facts["workBranch"] != branch {
		t.Fatal("missing confirmed scope", f)
	}
	a.WorkerOwner = bot.ID
	a.WorkerRevision = digest(encode(bot.Execution))
	q.SessionID = a.ID
	q.Questions[0].ID = "target"
	a.Decisions = []Decision{*q}
	a.requests = map[string]string{"request": q.ID}
	a.pendingAnswer = &nativeAnswer{key: "request", answers: make(chan map[string]string, 1)}
	_, e = s.answerFactLocked(f, "targetBranch")
	check(e)
	select {
	case answers := <-a.pendingAnswer.answers:
		if answers["target"] != "main" || a.Decisions[0].Origin != "主控代答 · targetBranch" {
			t.Fatal(answers)
		}
	default:
		t.Fatal("missing native response")
	}
	s.mu.Unlock()
	s.nativeWritten(a, "request")
	s.mu.Lock()
	if a.Decisions[0].State != "delivered" {
		t.Fatal("missing receipt")
	}
	a.State = "ready"
	a.ExecutionID = ""
	a.Turn = ""
	task.State = "verified"
	task.ResultID = uid()
	task.Lease = &TreeLease{Owner: task.ID, Key: identity(tree), Baseline: b.Baseline, State: "ready"}
	task.Review = &WorkerReview{Native: true, Result: task.ResultID, Validation: "passed", ReportedMR: receipt.MR}
	first, facts := observeGit(*task)
	if first.Commit != receipt.Commit || first.Push != receipt.Commit || first.Delivery != "checking" {
		t.Fatal(first)
	}
	task.Evidence = facts
	task.Review = &first
	b.State = "done"
	check(s.saveBatch(&b))
	run(workFact{Resource: "mr-42", Version: "1", Action: "published", MR: receipt.MR, Target: "main", Branch: branch, Head: receipt.Commit, Proof: uid()})
	t.Log("first MR", receipt.MR, "after", time.Since(start))
	comment := workFact{Resource: "review-01", Version: "2", Action: "review", MR: receipt.MR, Target: "main", Head: receipt.Commit, Branch: branch, Comment: "review-01", Summary: "统一改成43", Proof: uid()}
	run(comment)
	cmd, action := s.nextCorrection()
	if action == "" || cmd.Session != a.ID {
		t.Fatal("missing original worker")
	}
	current, e := s.linkAfterReply(a, cmd.ID, action, "")
	check(e)
	check(s.saveBatch(current))
	s.finishContinuation(action, "sent")
	head := deliver("43")
	v := &current.Tasks[0]
	v.State = "verified"
	v.ResultID = uid()
	v.Review = &WorkerReview{Native: true, Result: v.ResultID, Validation: "passed", ReportedMR: receipt.MR}
	observation, more := observeGit(*v)
	v.Review = &observation
	v.Evidence = more
	current.State = "done"
	check(s.saveBatch(current))
	run(workFact{Resource: "mr-42", Version: "2", Action: "published", MR: receipt.MR, Target: "main", Branch: branch, Head: head, Proof: uid()})
	if head == receipt.Commit || v.Review.Push != head || count != 0 || reads != 0 {
		t.Fatal("worker delivery", head, count, reads)
	}
	run(workFact{Resource: "mr-42", Version: "3", Action: "merged", MR: receipt.MR, Target: "main", Head: head, Branch: branch, Proof: uid()})
	updated, e := batchFrom(s.db, id)
	check(e)
	if updated.Tasks[0].Ticket.State != "completed" {
		t.Fatal("goal not complete")
	}
	t.Log("same ticket, one MR, two commits, platform merge confirmed")
}
