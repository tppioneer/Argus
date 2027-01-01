package live

import (
	"io"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func sampleInbox(t *testing.T, paths ...string) (*Service, EventSource, ProjectBot, string) {
	t.Helper()
	s, err := open(t.TempDir(), paths)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { Close(s) })
	p := useDefaultProject(t, s)
	v := EventSource{Instance: "mr", Enabled: true, Revision: 1, EventManifest: EventManifest{Account: "dev", Runtime: "mcp"}}
	if _, err = s.db.Exec("INSERT INTO event_sources VALUES(?,1,?,1,0)", v.Instance, string(encode(v))); err != nil {
		t.Fatal(err)
	}
	b := ProjectBot{ID: uid(), Name: "巡检", ProjectID: p.ID, Revision: 1}
	if _, err = s.db.Exec("INSERT INTO project_bots VALUES(?,?,1,?)", b.ID, p.ID, string(encode(b))); err != nil {
		t.Fatal(err)
	}
	c, err := s.InitialBotConversation(b.ID)
	if err != nil {
		t.Fatal(err)
	}
	return s, v, b, c.ID
}
func TestReviewContinuation(t *testing.T) {
	s, v, bot, topic := sampleInbox(t)
	project, err := s.botProject(bot.ProjectID)
	if err != nil {
		t.Fatal(err)
	}
	repo := project.Directory
	git := func(args ...string) string {
		r, err := gitAt(repo, args...)
		if err != nil {
			t.Fatal(args[0], err)
		}
		return r
	}
	remote := t.TempDir()
	wt := filepath.Join(t.TempDir(), "work")
	git("init", "-b", "main")
	// Keep the fixture checkout byte-identical to the LF snapshot on Windows.
	git("config", "core.autocrlf", "false")
	git("config", "user.name", "Argus")
	git("config", "user.email", "test@example.invalid")
	before, after := []byte("package export\n"), []byte("package export\n// Include last row.\n")
	if err = os.WriteFile(filepath.Join(repo, "export.go"), before, 0600); err != nil {
		t.Fatal(err)
	}
	git("add", "export.go")
	git("commit", "-m", "Initial export")
	git("init", "--bare", remote)
	git("remote", "add", "origin", remote)
	git("worktree", "add", "-b", "fix/export", wt)
	git("push", "origin", "main", "fix/export")
	sha := git("rev-parse", "HEAD")
	origin, _ := remoteInfo(repo)
	v.Mapping = &SourceMapping{Kind: "review", Service: SourceTool{Server: "sample"}}
	if _, err = s.db.Exec("UPDATE event_sources SET manifest=? WHERE id=?", string(encode(v)), v.Instance); err != nil {
		t.Fatal(err)
	}
	b := Batch{ID: uid(), ProjectID: bot.ProjectID, BotID: bot.ID, ConversationID: topic, State: "done", Contract: 1, Version: 1, Target: "main", Origin: origin, Baseline: sha, Authorization: uid(), Sources: []string{"修复导出"}}
	u := Task{ID: uid(), SessionID: uid(), ExecutionID: uid(), Mode: "mr", Title: "修复导出", Sources: []int{1}, Branch: "fix/export", State: "verified", Workspace: wt, ResultID: "r", Review: &WorkerReview{Result: "r", Delivery: "done", Commit: sha, MR: "!12"}}
	u.Lease = &TreeLease{Key: identity(wt), Owner: u.ID, State: "ready"}
	b.grantTask(&u, []string{u.ID}, "card", uid())
	b.Tasks = []Task{u}
	if err := s.saveBatch(&b); err != nil {
		t.Fatal(err)
	}
	x, err := s.SaveObservation(BotSubscription{Bot: bot.ID, Project: bot.ProjectID, Topic: topic, Instance: v.Instance, SourceRevision: 1, Ticket: b.Tasks[0].Ticket.ID, Resource: "!12", Repo: "repo", Actor: "reviewer", Head: sha, Branch: u.Branch, Target: b.Target, Auto: "follow", Budget: 1, Active: true})
	if err != nil {
		t.Fatal(err)
	}
	e := sourceEvent{ID: "comment-1", Revision: "1", Type: "review", Resource: x.Resource, Repo: x.Repo, Target: b.Target, Branch: u.Branch, Actor: x.Actor, Head: sha, OccurredAt: time.Now().Add(time.Second).Format(time.RFC3339Nano), Summary: "导出需包含最后一行"}
	if _, err = (producer{v.Instance, v.Account, ""}).accept(s.db, []sourceEvent{e}, []string{"observe"}, "", ""); err != nil {
		t.Fatal(err)
	}
	var id string
	if err = s.db.QueryRow("SELECT id FROM bot_actions WHERE state='queued' AND ticket=?", x.Ticket).Scan(&id); err != nil {
		t.Fatal(err)
	}
	if _, err = s.db.Exec("UPDATE bot_actions SET state='sending' WHERE id=?", id); err != nil {
		t.Fatal(err)
	}
	a := &session{Session: Session{Directory: repo, ProjectID: bot.ProjectID, Workspace: wt, TreeKey: identity(wt), TaskBranch: u.Branch, State: "ready", ID: u.SessionID, BatchID: b.ID, TaskID: u.ID}}
	follow, err := s.linkAfterReply(a, uid(), id)
	if err != nil || follow.Tasks[0].Continuation != id || follow.Tasks[0].Ticket.Goal != "merge" {
		t.Fatal(err)
	}

	if err = s.saveBatch(follow); err != nil {
		t.Fatal(err)
	}
	s.sessions[a.ID] = a
	if err = os.WriteFile(filepath.Join(wt, "export.go"), after, 0600); err != nil {
		t.Fatal(err)
	}
	hash, err := projectTar(wt, io.Discard)
	if err != nil {
		t.Fatal(err)
	}
	task := &follow.Tasks[0]
	task.ScopeCount = 1
	task.ResultID = "rechecked"
	task.Attempt = follow.attempt(*task)
	task.State = "verified"
	task.Review = &WorkerReview{Result: task.ResultID, Validation: "passed", Delivery: "none"}
	task.Evidence = []WorkerFact{{ExecutionID: task.ExecutionID, Tool: "repo_edit", Path: "export.go", Before: digest(before), After: digest(after)}, {ExecutionID: task.ExecutionID, Tool: "repo_test", Image: "sample", Snapshot: hash}}
	follow.State = "done"
	if err = s.saveBatch(follow); err != nil {
		t.Fatal(err)
	}
	var receipt string
	if err = s.db.QueryRow("SELECT receipt FROM bot_actions WHERE id=? AND state='verified'", id).Scan(&receipt); err != nil {
		t.Fatal(err)
	}
	q := EffectRequest{Ticket: x.Ticket, Receipt: receipt, Kind: "push"}
	preview, err := s.ApplyBotEffect(q)
	if err != nil {
		t.Fatal("preview", err)
	}
	q.Token = preview.Token
	proof, err := s.ApplyBotEffect(q)
	if err != nil || proof.State != "done" || proof.After == sha {
		t.Fatal("push", err, proof.Note)
	}
	tip, err := remoteHead(wt, u.Branch)
	if err != nil || tip != proof.After {
		t.Fatal("readback", err)
	}
	view, err := s.BotObservations(bot.ID)
	if err != nil || len(view.Recent) != 1 || len(view.Recent[0].Effects) != 1 || view.Recent[0].Effects[0].Proof != tip {
		t.Fatal("receipt", err)
	}

	e.ID, e.Revision, e.Head, e.Type, e.Status = "merge-1", "2", tip, "mr", "merged"
	e.OccurredAt = time.Now().Add(time.Second).Format(time.RFC3339Nano)
	if _, err = (producer{v.Instance, v.Account, ""}).accept(s.db, []sourceEvent{e}, []string{"observe"}, "", ""); err != nil {
		t.Fatal(err)
	}
	_, closed, err := readTicketTask(s.db, x.Ticket)
	if err != nil || closed.Ticket.State != "completed" || closed.SessionID != u.SessionID || closed.ExecutionID == u.ExecutionID {
		t.Fatal(err, closed.Ticket)
	}
}
