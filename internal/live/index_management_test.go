package live

import (
	"argus.local/desktop/internal/agent"
	"database/sql"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestSyncedSessionManagement(t *testing.T) {
	root := t.TempDir()
	s, err := open(root, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { Close(s) }()
	p := useDefaultProject(t, s)
	products := []string{"codex", "opencode-acp", "dsh", "agy", "zcode"}
	var entries []nativeRow
	scan := func() {
		t.Helper()
		b := catalogBatch{at: time.Now(), groups: map[string]*catalogGroup{}}
		req := ApplyRequest{Scan: "preview", Project: p.ID, Auto: true}
		for _, r := range entries {
			b.collect([]nativeRow{r}, []Project{p}, r.info.Agent)
		}
		for k := range b.groups {
			req.Tokens = append(req.Tokens, k)
		}
		s.scans = map[string]catalogBatch{"preview": b}
		if _, e := s.ApplySync(req); e != nil {
			t.Fatal(e)
		}
	}
	for _, id := range products {
		for _, thread := range []string{"metadata", "linked", "keep"} {
			entries = append(entries, nativeRow{project: p, info: agent.Installation{Agent: id, Path: "fixture"}, namespace: "library", profile: id + "-account", thread: thread, coverage: "full", title: "讨论", items: []Item{{ID: "first", Role: "user", Text: "核对", State: "recorded"}}})
		}
	}
	scan()
	for _, r := range entries {
		key := indexKey(r.info.Agent, r.namespace, r.thread)
		switch r.thread {
		case "metadata":
			for _, action := range []string{"archive", "restore", "remove"} {
				if e := s.OrganizeIndex(key, action, ""); e != nil {
					t.Fatal(action, e)
				}
			}
		case "linked":
			if e := s.OrganizeIndex(key, "pin", ""); e != nil {
				t.Fatal(e)
			}
			if e := s.OrganizeIndex(key, "rename", "联调"); e != nil {
				t.Fatal(e)
			}
			id, e := s.bindNative(r, "", 0)
			if e != nil || !s.sessions[id].Pinned || s.sessions[id].Title != "联调" {
				t.Fatal(e)
			}
			if e = s.OrganizeSession(id, "remove", ""); e != nil {
				t.Fatal(e)
			}
		}
	}
	Close(s)
	reopened, e := open(root, nil)
	if e != nil {
		t.Fatal(e)
	}
	s = reopened
	scan()
	view, e := s.SubscriptionState()
	if e != nil || len(view.Rows) != len(products) || len(view.Past) != 0 {
		t.Fatal(view, e)
	}
	for _, r := range view.Rows {
		if r.ID != indexKey(r.Agent, "library", "keep") {
			t.Fatal(r)
		}
	}
	boards, e := s.BoardCandidates()
	if e != nil || len(boards) != len(products) {
		t.Fatal(boards, e)
	}
	for _, a := range s.sessions {
		if !a.Detached || !a.Removed || len(a.Items) != 1 {
			t.Fatal("local history")
		}
	}
}

func TestOpenCodeArchiveMetadata(t *testing.T) {
	root := t.TempDir()
	t.Setenv("XDG_DATA_HOME", root)
	t.Setenv("OPENCODE_DB", "")
	if err := os.Mkdir(filepath.Join(root, "opencode"), 0700); err != nil {
		t.Fatal(err)
	}
	db, err := sql.Open("sqlite", filepath.Join(root, "opencode", "opencode.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	s, err := open(t.TempDir(), nil)
	if err != nil {
		t.Fatal(err)
	}
	defer Close(s)
	p := useDefaultProject(t, s)
	if _, err = db.Exec("CREATE TABLE session(id TEXT PRIMARY KEY, directory TEXT,parent_id TEXT,time_archived INTEGER); INSERT INTO session VALUES('one',?,NULL,123)", p.Directory); err != nil {
		t.Fatal(err)
	}
	ns := digest(encode([]string{"opencode", root}))
	r := indexRecord{IndexItem: IndexItem{ID: indexKey("opencode-acp", ns, "one"), Project: p.ID, Agent: "opencode-acp"}, Thread: "one", Program: "fixture", Namespace: ns}
	if _, err = s.db.Exec("INSERT INTO session_index VALUES(?,?,?)", r.ID, p.ID, string(encode(r))); err != nil {
		t.Fatal(err)
	}
	rows := s.openArchiveEvidence(t.Context(), "fixture", nil)
	if len(rows) != 1 || !rows[0].archived {
		t.Fatal(rows)
	}
	if _, err = db.Exec("UPDATE session SET time_archived=NULL"); err != nil {
		t.Fatal(err)
	}
	rows = s.openArchiveEvidence(t.Context(), "fixture", []nativeRow{{thread: "one", project: p}})
	if !rows[0].archiveKnown || rows[0].archived {
		t.Fatal(rows)
	}
}
