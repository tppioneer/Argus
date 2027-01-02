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
	if os.Getenv("ARGUS_TEST_CHECK_IMAGE") == "" {
		t.Skip("requires a local verification fixture")
	}
	check := func(e error) {
		t.Helper()
		if e != nil {
			t.Fatal(e)
		}
	}
	start := time.Now()
	checkProfiles["fixture"] = [2]string{os.Getenv("ARGUS_TEST_CHECK_IMAGE"), "/usr/local/bin/argus-check"}
	defer delete(checkProfiles, "fixture")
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
	prepare := func(body, before, exec string) []WorkerFact {
		var list []WorkerFact
		for _, name := range []string{"answer.txt", "expected.txt"} {
			f := WorkerFact{ExecutionID: exec, Tool: "repo_edit"}
			_, e := runRepoTool(tree, "repo_edit", repoRequest{Path: name, Before: before, After: body}, true, &f)
			check(e)
			list = append(list, f)
		}
		f := WorkerFact{ExecutionID: exec, Tool: "repo_test"}
		result, e := isolatedTest(context.Background(), tree, "fixture", &f)
		check(e)
		if f.Exit != 0 {
			t.Fatal(result)
		}
		return append(list, f)
	}
	exec := uid()
	facts := prepare("42\n", "", exec)
	files, proof := workerFiles(tree, facts)
	receipt := GitReceipt{Verification: &proof, Branch: branch, Head: b.Baseline, Origin: origin, Plan: GitPlan{Method: "mr", Target: "main"}}
	state, note := deliverGitChecked(tree, &receipt, "fix: initial", files, func(GitReceipt) bool { return true }, func() bool { return s.claimValid(b) })
	if state != "done" {
		t.Fatal(state, note)
	}
	task := &b.Tasks[0]
	task.SessionID = a.ID
	task.Workspace = tree
	task.ExecutionID = exec
	task.State = "verified"
	task.ResultID = uid()
	task.Evidence = facts
	task.Review = &WorkerReview{Version: 1, Result: task.ResultID, Validation: "passed", Delivery: "done", MR: receipt.MR, Commit: receipt.Commit, Push: branch}
	b.State = "done"
	check(s.saveBatch(&b))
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
	more := prepare("43\n", "42\n", cmd.ID)
	v := &current.Tasks[0]
	v.State = "verified"
	v.ResultID = uid()
	v.Review = &WorkerReview{Version: 2, Result: v.ResultID, Validation: "passed"}
	v.Evidence = more
	current.State = "done"
	check(s.saveBatch(current))
	s.nextWorkPush()
	s.mu.Unlock()
	s.wg.Wait()
	s.mu.Lock()
	updated, e := batchFrom(s.db, id)
	check(e)
	head := git(tree, "rev-parse", "HEAD")
	if head == receipt.Commit || updated.Tasks[0].Review.Commit != head {
		t.Fatal("push missing", updated.Tasks[0].Review)
	}
	s.nextWorkReply()
	s.mu.Unlock()
	s.wg.Wait()
	s.mu.Lock()
	var status string
	check(s.db.QueryRow("SELECT state FROM bot_effects WHERE kind='reply'").Scan(&status))
	if status != "done" || count != 1 || reads != 1 {
		t.Fatal(status, count, reads)
	}
	run(workFact{Resource: "mr-42", Version: "3", Action: "merged", MR: receipt.MR, Target: "main", Head: head, Branch: branch, Proof: uid()})
	updated, e = batchFrom(s.db, id)
	check(e)
	if updated.Tasks[0].Ticket.State != "completed" {
		t.Fatal("goal not complete")
	}
	s.mu.Unlock()
	projection, err := s.BotBatches(bot.ID)
	s.mu.Lock()
	check(err)
	progress := projection[0].WorkProgress
	if progress == nil || progress.Confirmed != 1 || progress.Comments != 1 || progress.Comment != "统一改成43" {
		t.Fatal("missing review evidence", progress)
	}
	t.Log("same ticket, same session, verified two commits, one reply and readback, closed with platform evidence", time.Since(start))
}
