package live

import (
	"testing"
	"time"

	"argus.local/desktop/internal/agent"
)

func TestProjectSubscriptions(t *testing.T) {
	root, dir := t.TempDir(), t.TempDir()
	s, err := open(root, nil)
	if err != nil {
		t.Fatal(err)
	}
	batch := catalogBatch{at: time.Now(), groups: map[string]*catalogGroup{}}
	for _, id := range []string{"codex", "opencode-acp", "dsh", "zcode", "agy"} {
		r := nativeRow{project: Project{Directory: dir}, info: agent.Installation{Agent: id, Path: id}, thread: "one", namespace: "library", profile: "profile", title: "讨论", updated: "2026-05-01T10:00:00Z"}
		list := []nativeRow{r}
		if id == "codex" {
			list[0].origin = CodexOrigin{Key: "desktop", Name: "桌面端"}
			r.thread = "two"
			r.origin = CodexOrigin{Key: "release", Name: "体验版发布"}
			list = append(list, r)
		}
		batch.collect(list, nil, id)
	}
	req := ApplyRequest{Scan: "all", Auto: true}
	var keep []string
	for key, g := range batch.groups {
		req.Tokens = append(req.Tokens, key)
		if g.source.Origin != "release" {
			keep = append(keep, key)
		}
	}
	s.scans = map[string]catalogBatch{"all": batch}
	pid, err := s.ApplySync(req)
	if err != nil {
		t.Fatal(err)
	}
	state, err := s.SubscriptionState()
	if err != nil || len(state.Projects) != 1 || !state.Projects[0].Auto || len(state.Rows) != 6 || len(s.sessions) != 0 {
		t.Fatal(state, err)
	}
	for _, g := range batch.groups {
		g.p.ID = pid
	}
	s.scans["edit"] = batch
	if _, err = s.ApplySync(ApplyRequest{Scan: "edit", Project: pid, Auto: true, Tokens: keep}); err != nil {
		t.Fatal(err)
	}
	if err = s.SetSyncPaused(pid, true); err != nil {
		t.Fatal(err)
	}
	Close(s)
	s, err = open(root, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer Close(s)
	state, err = s.SubscriptionState()
	if err != nil || len(state.Projects) != 1 || state.Projects[0].Auto || len(state.Projects[0].Sources) != 5 || len(state.Rows) != 6 {
		t.Fatal(state, err)
	}
	if err = s.SetSyncPaused(pid, false); err != nil {
		t.Fatal(err)
	}
}

func TestRemoveAndReAddSubscribedProject(t *testing.T) {
	root, dir := t.TempDir(), t.TempDir()
	s, err := open(root, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		if s != nil {
			Close(s)
		}
	}()
	batch := catalogBatch{at: time.Now(), groups: map[string]*catalogGroup{}}
	installation := agent.Installation{Agent: "codex", Path: "codex"}
	row := nativeRow{project: Project{Directory: dir}, info: installation, thread: "original", namespace: "library", profile: "profile", title: "原会话"}
	batch.collect([]nativeRow{row}, nil, "codex")
	req := ApplyRequest{Scan: "add", Auto: true}
	for k := range batch.groups {
		req.Tokens = append(req.Tokens, k)
	}
	s.scans = map[string]catalogBatch{"add": batch}
	pid, err := s.ApplySync(req)
	if err != nil {
		t.Fatal(err)
	}
	a := newSession()
	a.Session = Session{ID: uid(), Directory: dir, ProjectID: pid, Thread: row.thread, Title: row.title, Profile: row.profile, Namespace: row.namespace, Imported: true, Installation: installation, State: "offline"}
	a.put(Item{ID: uid(), Role: "user", Text: "继续原任务", State: "complete"})
	s.sessions[a.ID] = a
	s.order = append(s.order, a.ID)
	if err = s.commit(a, nil); err != nil {
		t.Fatal(err)
	}
	if err = s.RemoveProject(pid); err != nil {
		t.Fatal(err)
	}
	Close(s)
	s, err = open(root, nil)
	if err != nil {
		t.Fatal(err)
	}
	snap, err := s.Snapshot()
	if err != nil || len(snap.Projects) != 0 || len(snap.Sessions) != 0 {
		t.Fatal("removed membership", err)
	}
	view, err := s.SubscriptionState()
	if err != nil || len(view.Projects) != 0 || len(view.Rows) != 0 {
		t.Fatal("removed subscription", err)
	}
	s.pick = func() (string, error) { return dir, nil }
	choice, err := s.PickProjectDirectory()
	if err != nil {
		t.Fatal(err)
	}
	restored, err := s.CreateProject(choice.Token, "原项目", "orbit")
	if err != nil || restored != pid {
		t.Fatal("project identity", err)
	}
	snap, err = s.Snapshot()
	if err != nil || len(snap.Sessions) != 1 || snap.Sessions[0].ID != a.ID || snap.Sessions[0].Messages[0].Text != "继续原任务" {
		t.Fatal("original message", err)
	}
	view, err = s.SubscriptionState()
	if err != nil || len(view.Projects) != 0 || len(view.Rows) != 1 || view.Rows[0].Session != a.ID {
		t.Fatal("restored index", err)
	}
}
