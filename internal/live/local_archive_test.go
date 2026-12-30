package live

import "testing"

// Explicitly organize linked histories without contacting the native client.
func TestLocalArchiveAndRestore(t *testing.T) {
	root := t.TempDir()
	check := func(e error) {
		t.Helper()
		if e != nil {
			t.Fatal(e)
		}
	}
	s, e := open(root, nil)
	check(e)
	p := useDefaultProject(t, s)
	var ids, keys []string
	for _, title := range []string{"搜索条件", "发布计划"} {
		a := newSession()
		a.Session = Session{ID: uid(), Title: title, State: "offline", ProjectID: p.ID, Directory: p.Directory, Imported: true, Thread: uid(), Namespace: "original", Profile: "profile", Program: "codex", NativeState: "missing"}
		a.Installation.Agent = "codex"
		a.put(Item{ID: uid(), Role: "user", Text: title, State: "complete"})
		s.sessions[a.ID] = a
		s.order = append(s.order, a.ID)
		ids = append(ids, a.ID)
		keys = append(keys, boardKey(a))
		check(s.commit(a, nil))
	}
	b, e := s.SaveBoard(Board{Name: "日常", View: "auto", Members: keys})
	check(e)
	cards, e := s.ReadBoard(b.ID, "")
	check(e)
	if len(cards.Upserts) != 2 || cards.Upserts[0].UnavailableReason != "missing" {
		t.Fatal(cards)
	}
	a := s.sessions[ids[0]]
	thread := a.Thread
	_, e = s.ArchiveOne(a.ID, a.seq, localChoice)
	check(e)
	rows, e := s.ArchivePreview()
	check(e)
	var requests []ArchiveRequest
	for _, r := range rows {
		if r.LocalOption {
			requests = append(requests, ArchiveRequest{ID: r.ID, Token: r.Token, LocalOnly: true})
		}
	}
	result, e := s.Archive(requests)
	check(e)
	if len(result) != 1 || result[0].Scope != "local" || result[0].ID != ids[1] {
		t.Fatal(result)
	}
	Close(s)
	s, e = open(root, nil)
	check(e)
	defer Close(s)
	a = s.sessions[ids[0]]
	check(s.followArchive(a, indexRecord{IndexItem: IndexItem{Project: p.ID, SourceActive: true}, Profile: a.Profile, Program: a.Program}))
	cards, e = s.ReadBoard(b.ID, "")
	check(e)
	if !a.LocalArchived || !a.Archived || len(cards.Upserts) != 2 || cards.Upserts[0].UnavailableReason != "archived" {
		t.Fatal(cards)
	}
	check(s.RestoreArchive(a.ID))
	if a.Archived || a.LocalArchived || a.Thread != thread || a.NativeState != "missing" || len(a.Items) != 1 || a.Items[0].Text != a.Title {
		t.Fatal("restored binding and history")
	}
}
