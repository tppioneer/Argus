package live

import "testing"

func TestBotMandateDispatch(t *testing.T) {
	t.Run("review then dispatch", func(t *testing.T) { checkBotMandate(t, false) })
	t.Run("direct analysis", func(t *testing.T) { checkBotMandate(t, true) })
}

func checkBotMandate(t *testing.T, direct bool) {
	s, err := open(t.TempDir(), nil)
	if err != nil {
		t.Fatal(err)
	}
	defer Close(s)
	bot := ProjectBot{ID: uid(), Name: "排查", ProjectID: useDefaultProject(t, s).ID, Program: "codex", Revision: 1}
	if _, err = s.db.Exec("INSERT INTO project_bots VALUES(?,?,?,?)", bot.ID, bot.ProjectID, 1, string(encode(bot))); err != nil {
		t.Fatal(err)
	}
	topic, err := s.OpenBotConversation(bot.ID)
	if err != nil {
		t.Fatal(err)
	}
	c := PlanIntent{ID: uid(), ConversationID: topic.ID, BotID: bot.ID, Text: "查清 104821、104822 的根因，先别改"}
	if direct {
		c.Text = "请并行派发以下问题单，只读分析。\nDTS 104821 上传\nDTS 104822 下载"
	}
	if _, err = s.db.Exec("INSERT INTO bot_messages(id,conversation,kind,body) VALUES(?,?,'user',?)", c.ID, topic.ID, c.Text); err != nil {
		t.Fatal(err)
	}
	m := coordinator{input: c, host: s, bot: bot.ID, conversation: topic.ID, project: bot.ProjectID, sources: botSources(c.Text), run: uid()}
	s.mu.Lock()
	s.loaded = false // inspect accepted queue before starting CLI processes
	s.mu.Unlock()
	request := object{"source": "current", "Tasks": []Task{
		{Title: "104821", Reason: "上传", Sources: []int{1}, Checks: []string{"定位上传"}},
		{Title: "104822", Reason: "下载", Sources: []int{2}, Checks: []string{"定位下载"}},
	}}
	if direct {
		request["dispatchRead"] = object{"intentRef": c.ID, "instruction": c.Text}
	}
	reply, err := m.createTasks(encode(request))
	if !direct {
		plan := reply
		if err != nil || plan["directReadEligible"] != true {
			t.Fatal(err, plan)
		}
		reply, err = m.dispatchTasks(encode(object{"intentRef": c.ID, "instruction": c.Text, "batchId": plan["batchId"], "planVersion": plan["planVersion"], "expectedRevision": plan["expectedRevision"], "selectedTaskIds": plan["selectedTaskIds"]}))
	}
	if err != nil || reply["status"] != "accepted" {
		t.Fatal(err, reply)
	}
	b, err := batchFrom(s.db, m.created)
	if err != nil || len(b.Tasks) != 2 || !b.eligible(b.Tasks[0]) || !b.eligible(b.Tasks[1]) || b.Tasks[0].Mandate.ID == b.Tasks[1].Mandate.ID || b.Tasks[0].Mandate.IntentRef != c.ID {
		t.Fatal(err, b)
	}
	if direct {
		receipt, e := s.ApprovePlan(Approval{BatchID: b.ID, Revision: m.newPlan.Revision, Mode: "read", Start: true})
		if e != nil || receipt.Revision != b.Revision || receipt.Authorization != b.Authorization || len(receipt.Sources) != 2 {
			t.Fatal(e, receipt)
		}
	}
	next, err := s.ControlBatch(BatchAction{Action: "append", BatchID: b.ID, Revision: b.Revision, Text: "104823 另查缓存"})
	if err != nil || len(next.Tasks) != 3 || next.Tasks[0].Mandate.ID != b.Tasks[0].Mandate.ID || next.Tasks[2].Mandate.SelectionDigest == b.Tasks[0].Mandate.SelectionDigest || next.Tasks[2].Mandate.Outcome != "analyze" {
		t.Fatal(err, next)
	}
}
