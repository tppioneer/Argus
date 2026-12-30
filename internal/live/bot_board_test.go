package live

import (
	"fmt"
	"testing"
)

func TestBotBoardRecentActivity(t *testing.T) {
	s, err := open(t.TempDir(), nil)
	check := func(err error) {
		t.Helper()
		if err != nil {
			t.Fatal(err)
		}
	}
	check(err)
	defer Close(s)
	project := useDefaultProject(t, s)
	b := ProjectBot{ID: uid(), ProjectID: project.ID, Name: "巡检", Revision: 1}
	_, err = s.db.Exec("INSERT INTO project_bots VALUES(?,?,1,?)", b.ID, b.ProjectID, string(encode(b)))
	check(err)
	board, err := s.EnsureBotBoard(b.ID)
	check(err)
	var topics []string
	for i := range 6 {
		c, err := s.OpenBotConversation(b.ID)
		check(err)
		topics = append(topics, c.ID)
		_, err = s.db.Exec("UPDATE bot_conversations SET active=?,title=? WHERE id=?", 1000+i, fmt.Sprintf("巡检 %d", i), c.ID)
		check(err)
		batch := uid()
		_, err = s.db.Exec("INSERT INTO bot_batches VALUES(?,?,1,'{}')", batch, b.ID)
		check(err)
		_, err = s.db.Exec("INSERT INTO bot_links VALUES(?,?)", batch, c.ID)
		check(err)
		a := newSession()
		a.Session = Session{ID: uid(), ProjectID: project.ID, Title: "核对回执", TaskID: uid(), BatchID: batch, ExecutionID: uid(), State: "running"}
		a.Installation.Agent = "codex"
		if i == 0 {
			a.Decisions = []Decision{{ID: uid(), Blocking: true, ExecutionID: a.ExecutionID, State: "pending", Kind: "question", WaitingSince: 900}}
		}
		s.order = append(s.order, a.ID)
		s.sessions[a.ID] = a
	}
	v, err := s.ReadBotBoard(board, "")
	check(err)
	if len(v.Recent) != 5 || v.Current.ID != topics[5] || len(v.Cards) != 1 || len(v.Waiting) != 1 || v.Waiting[0].Topic != topics[0] {
		t.Fatal(v)
	}
	tx, err := s.db.Begin()
	check(err)
	check(addMessage(tx, uid(), topics[0], "user", "继续跟进", ""))
	check(tx.Commit())
	v, err = s.ReadBotBoard(board, topics[1])
	check(err)
	if v.Current.ID != topics[1] || v.Recent[0].ID != topics[0] || v.Recent[4].ID != topics[2] {
		t.Fatal(v)
	}
	counts, err := s.BoardCounts()
	check(err)
	if c := counts[board]; c["run"] != 4 || c["wait"] != 1 || c["recent"] != 5 {
		t.Fatal(c)
	}
}
