package live

import "testing"

func TestProjectConversationJournal(t *testing.T) {
	root := t.TempDir()
	s, err := open(root, nil)
	if err != nil {
		t.Fatal(err)
	}
	bot := ProjectBot{ID: uid(), Name: "巡检助手", ProjectID: useDefaultProject(t, s).ID, Revision: 1}
	_, err = s.db.Exec("INSERT INTO project_bots VALUES(?,?,?,?)", bot.ID, bot.ProjectID, 1, string(encode(bot)))
	if err != nil {
		t.Fatal(err)
	}
	thread, err := s.OpenBotConversation(bot.ID)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = s.SaveBotDraft(bot.ID, thread.ID, "待补充分析", thread.Revision); err != nil {
		t.Fatal(err)
	}
	Close(s)
	s, err = open(root, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer Close(s)
	rows, err := s.BotConversations(bot.ID)
	if err != nil || len(rows) != 1 || rows[0].ID != thread.ID || rows[0].Draft != "待补充分析" {
		t.Fatal(rows, err)
	}
}

func TestCurrentBotSelection(t *testing.T) {
	b := Batch{Tasks: []Task{{ID: "search"}, {ID: "upload"}, {ID: "billing"}}}
	ids := selectedTasks(b, []string{"billing"})
	if len(ids) != 2 || ids[0] != "search" || ids[1] != "upload" {
		t.Fatal(ids)
	}
}
