package live

import (
	"slices"
	"testing"
	"time"
)

func TestBoardMembership(t *testing.T) {
	root := t.TempDir()
	check := func(e error) {
		t.Helper()
		if e != nil {
			t.Fatal(e)
		}
	}
	s, e := open(root, nil)
	check(e)
	a := newSession()
	p := useDefaultProject(t, s)
	a.Session = Session{ID: uid(), State: "offline", Title: "发布计划", ProjectID: p.ID, Directory: p.Directory}
	s.sessions[a.ID] = a
	s.order = append(s.order, a.ID)
	check(s.commit(a, nil))
	choices, e := s.BoardCandidates()
	check(e)
	keys := []string{choices[0].Key}
	b, e := s.SaveBoard(Board{Name: "产品研发", View: "auto", Members: keys})
	check(e)
	_, e = s.SaveBoard(Board{Name: "日常工作", View: "compact", Members: keys})
	check(e)
	b.Members = nil
	b, e = s.SaveBoard(b)
	check(e)
	check(s.DeleteBoard(b.ID, b.Revision))
	Close(s)
	s, e = open(root, nil)
	check(e)
	defer Close(s)
	boards, e := s.ListBoards()
	check(e)
	if len(boards) != 1 || boards[0].View != "compact" || !slices.Equal(boards[0].Members, keys) || s.sessions[a.ID].Title != "发布计划" {
		t.Fatal(boards)
	}
	second, e := s.SaveBoard(Board{Name: "产品研发", View: "full", Members: keys})
	check(e)
	a = s.sessions[a.ID]
	_, e = s.ArchiveBoardSession(second.ID, second.Revision, a.ID, a.seq, localArchiveReason(a))
	check(e)
	boards, e = s.ListBoards()
	check(e)
	if !a.Archived || len(boards) != 2 || !slices.Equal(boards[0].Members, keys) || len(boards[1].Members) != 0 || boards[1].Revision != second.Revision+1 {
		t.Fatal("archive and unlink only the selected board", boards)
	}

}

func TestBoardTurnFlow(t *testing.T) {
	check := func(e error) {
		t.Helper()
		if e != nil {
			t.Fatal(e)
		}
	}
	s, e := open(t.TempDir(), nil)
	check(e)
	defer Close(s)
	useDefaultProject(t, s)
	var keys []string
	for _, product := range []string{"codex", "opencode", "opencode-acp", "dsh", "agy", "zcode"} {
		a := newSession()
		a.Session = Session{ID: uid(), ProjectID: s.projects[0].ID, Directory: s.directory, Title: product, Thread: uid(), State: "running", ExecutionID: uid(), Turn: uid()}
		a.Installation.Agent = product
		s.sessions[a.ID] = a
		s.order = append(s.order, a.ID)
		m := Item{ID: uid(), ExecutionID: a.ExecutionID, Role: "user", Text: "检查进展", State: "complete", Turn: a.Turn}
		a.put(m)
		check(s.commit(a, &Command{Action: "new", ID: m.ID}))
		keys = append(keys, boardKey(a))
	}
	b, e := s.SaveBoard(Board{Name: "产品研发", View: "auto", Members: keys})
	check(e)
	d, e := s.ReadBoard(b.ID, "")
	check(e)
	if d.Total != 6 || len(d.Upserts) != 6 || !d.Reset {
		t.Fatal(d)
	}
	for i, c := range d.Upserts {
		if c.Group != "run" || c.Key != keys[i] {
			t.Fatal(c)
		}
	}
	a := s.sessions[s.order[0]]
	d1 := Decision{ID: uid(), Kind: "question", SessionID: a.ID, ExecutionID: a.ExecutionID, Revision: 1, Blocking: true, State: "pending", Turn: a.Turn, Questions: []Question{{Question: "继续吗"}}}
	a.Decisions = append(a.Decisions, d1)
	step := func(group, phase string) {
		t.Helper()
		check(s.commit(a, nil))
		d, e = s.ReadBoard(b.ID, d.Cursor)
		check(e)
		if d.Reset || len(d.Upserts) != 1 || d.Upserts[0].Group != group || d.Upserts[0].Phase != phase {
			t.Fatal(d)
		}
	}
	step("wait", "等待回复")
	counts, e := s.BoardCounts()
	check(e)
	if counts[b.ID]["run"] != 5 || counts[b.ID]["wait"] != 1 {
		t.Fatal(counts)
	}
	a.Decisions[0].State = "submitted"
	a.Decisions[0].Revision++
	step("wait", "等待回执")
	a.Decisions[0].State = "delivered"
	a.Decisions[0].Revision++
	a.observation.Receipt = d1.ID
	check(s.commit(a, nil))
	a.put(Item{ID: uid(), Role: "assistant", Turn: a.Turn, State: "complete", Text: "已检查"})
	step("run", "进行中")
	a.transition(a.ExecutionID, "completed")
	a.State = "ready"
	a.Turn = ""
	a.ExecutionID = ""
	step("done", "已完成")
}

func TestIndexedBoardMemberBindsInPlace(t *testing.T) {
	check := func(e error) {
		t.Helper()
		if e != nil {
			t.Fatal(e)
		}
	}
	s, e := open(t.TempDir(), nil)
	check(e)
	defer Close(s)
	project := useDefaultProject(t, s)
	row := nativeRow{project: project, namespace: "sample", thread: "thread-1", title: "接口联调", profile: "cli", coverage: "full"}
	row.info.Agent = "codex"
	key := indexKey("codex", row.namespace, row.thread)
	syncedAt := time.Now().UnixMilli()
	_, e = s.db.Exec("INSERT INTO project_subscriptions(project,data) VALUES(?,?)", project.ID, string(encode(subscription{Updated: syncedAt})))
	check(e)
	idx := IndexItem{ID: key, Project: project.ID, Agent: "codex", Title: row.title, Updated: syncedAt - 60000}
	_, e = s.db.Exec("INSERT INTO session_index VALUES(?,?,?)", key, project.ID, string(encode(idx)))
	check(e)
	options, e := s.BoardCandidates()
	check(e)
	board, e := s.SaveBoard(Board{Name: "联调", View: "auto", Members: []string{options[0].Key}})
	check(e)
	d, e := s.ReadBoard(board.ID, "")
	check(e)
	if len(d.Upserts) != 1 || d.Upserts[0].Source != "index" || len(s.sessions) != 0 {
		t.Fatal(d)
	}
	if c := d.Upserts[0]; c.Group != "other" || c.Phase != "空闲" || c.Activity != idx.Updated || c.Observed != syncedAt {
		t.Fatal(c)
	}
	id, e := s.bindNative(row, "", 0)
	check(e)
	step := func(source, group, phase string) {
		t.Helper()
		d, e = s.ReadBoard(board.ID, d.Cursor)
		check(e)
		if d.Reset || d.Total != 1 || len(d.Upserts) != 1 {
			t.Fatal(d)
		}
		if c := d.Upserts[0]; c.Session != id || c.Key != board.Members[0] || c.Source != source || c.Group != group || c.Phase != phase {
			t.Fatal(c)
		}
	}
	step("index", "other", "空闲")
	a := s.sessions[id]
	a.State, a.ExecutionID, a.Turn = "running", uid(), uid()
	m := Item{ID: uid(), ExecutionID: a.ExecutionID, Role: "user", Text: "继续联调", State: "complete", Turn: a.Turn}
	a.put(m)
	check(s.commit(a, &Command{Action: "send", ID: m.ID}))
	step("local", "run", "进行中")
	a.transition(a.ExecutionID, "completed")
	a.State, a.ExecutionID, a.Turn = "ready", "", ""
	check(s.commit(a, nil))
	step("local", "done", "已完成")
}
