package live

import (
	"testing"
	"time"
)

// Walk the requested bulk flow in a disposable local profile.
func TestArchiveBotHistory(t *testing.T) {
	root := t.TempDir()
	s, e := open(root, nil)
	check := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	check(e)
	defer func() { Close(s) }()
	p := useDefaultProject(t, s)
	b := ProjectBot{ID: uid(), Name: "历史巡检", ProjectID: p.ID, Revision: 1}
	_, e = s.db.Exec("INSERT INTO project_bots VALUES(?,?,1,?)", b.ID, b.ProjectID, string(encode(b)))
	check(e)
	board, e := s.EnsureBotBoard(b.ID)
	check(e)
	batch := Batch{ID: uid(), BotID: b.ID, ProjectID: p.ID, Revision: 1, State: "done"}
	for range 50 {
		a := newSession()
		a.Session = Session{ID: uid(), ProjectID: p.ID, Directory: p.Directory, State: "offline", BatchID: batch.ID, TaskID: uid(), Title: "巡检结果"}
		s.sessions[a.ID] = a
		s.order = append(s.order, a.ID)
		check(s.commit(a, nil))
		batch.Tasks = append(batch.Tasks, Task{ID: a.TaskID, SessionID: a.ID, State: "analyzed"})
	}
	_, e = s.db.Exec("INSERT INTO bot_batches VALUES(?,?,1,?)", batch.ID, b.ID, string(encode(batch)))
	check(e)
	plan, e := s.PreviewBotCleanup(p.ID, b.ID, 1)
	check(e)
	if plan.Count != 50 || plan.Block != "" {
		t.Fatal(plan)
	}
	check(s.DeleteBotAndArchive(p.ID, b.ID, 1, plan.Token))
	deadline := time.Now().Add(10 * time.Second)
	for {
		jobs, e := s.BotCleanups()
		check(e)
		if len(jobs) == 1 && jobs[0].Archived == 50 {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal(jobs)
		}
		time.Sleep(20 * time.Millisecond)
	}
	Close(s)
	s, e = open(root, nil)
	check(e)
	jobs, e := s.BotCleanups()
	check(e)
	boards, e := s.ListBoards()
	check(e)
	if len(jobs) != 1 || jobs[0].Archived != 50 || len(boards) != 1 || boards[0].ID != board || boards[0].BotID != "" || len(boards[0].Members) != 0 {
		t.Fatal(jobs, boards)
	}
	check(s.RestoreArchive(batch.Tasks[0].SessionID))
}
