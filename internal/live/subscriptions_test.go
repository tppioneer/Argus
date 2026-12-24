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
