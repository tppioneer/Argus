package live

import "testing"

func TestProjectConversationJournal(t *testing.T) {
	root := t.TempDir()
	s, err := open(root, nil)
	if err != nil {
		t.Fatal(err)
	}
	bot := ProjectBot{ID: uid(), Name: "巡检助手", ProjectID: s.projects[0].ID, Revision: 1}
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

func TestConversationRouting(t *testing.T) {
	for _, step := range []struct{ query, action string }{
		{"先看看六张单有没有重复，暂时别派任务", "discuss"},
		{"#1050 搜索\n#1051 上传\n#1052 分页\n#1053 订单\n#1054 提交\n#1055 返回搜索", "plan"},
		{"确认下发", "start"}, {"开始执行", "start"}, {"确认下发、开始执行", "start"}, {"安排子 Agent 检查上传流程", "plan"},
		{"帮我安排一下分工", "plan"}, {"翻页也看一下", "clarify"}, {"请安排子 Agent 排查 25761008 的导出超时。", "read"}, {"还有什么在等我", "query"},
	} {
		if got := classifyBotInput(step.query, false); got != step.action {
			t.Fatal(step, got)
		}
	}
}
