package live

import (
	"strings"
	"testing"
	"time"
)

func sampleInbox(t *testing.T) (*Service, EventSource, ProjectBot, string) {
	t.Helper()
	s, err := open(t.TempDir(), nil)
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
	sha := strings.Repeat("a", 40)
	b := Batch{ID: uid(), ProjectID: bot.ProjectID, BotID: bot.ID, ConversationID: topic, State: "done", Contract: 1, Version: 1, Target: "main", Origin: "origin", Baseline: sha, Authorization: uid(), Sources: []string{"修复导出"}}
	u := Task{ID: uid(), SessionID: uid(), ExecutionID: uid(), Mode: "mr", Title: "修复导出", Sources: []int{1}, Branch: "fix/export", State: "verified", Workspace: t.TempDir(), ResultID: "r", Review: &WorkerReview{Result: "r", Delivery: "done", Commit: sha, MR: "!12"}}
	u.Lease = &TreeLease{Owner: u.ID, State: "ready"}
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
	a := &session{Session: Session{ID: u.SessionID, BatchID: b.ID, TaskID: u.ID}}
	follow, err := s.linkAfterReply(a, uid(), id)
	if err != nil || follow.Tasks[0].Continuation != id || follow.Tasks[0].Ticket.Goal != "merge" {
		t.Fatal(err)
	}
}
