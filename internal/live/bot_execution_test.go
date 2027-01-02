package live

import (
	"os"
	"path/filepath"
	"testing"
)

func TestBotExecutionConfigurationAndApproval(t *testing.T) {
	root := t.TempDir()
	s, e := open(root, nil)
	if e != nil {
		t.Fatal(e)
	}
	bot := ProjectBot{ID: uid(), Revision: 1, Name: "订单研发", ProjectID: useDefaultProject(t, s).ID, Program: "codex", HostAgent: "codex", Limit: 3}
	if _, e = s.db.Exec("INSERT INTO project_bots VALUES(?,?,1,?)", bot.ID, bot.ProjectID, string(encode(bot))); e != nil {
		t.Fatal(e)
	}
	v, e := s.ApplyBotExecution(ExecutionChange{RequestID: uid(), BotID: bot.ID, Revision: 1, Binding: &WorkerBinding{Policy: "inherit"}, Limit: 4})
	if e != nil {
		t.Fatal(e)
	}
	Close(s)
	s, e = open(root, nil)
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	got, e := s.GetBotExecution(bot.ID)
	if e != nil || got.Bot.Revision != v.Revision || got.Bot.Program != "codex" || got.Bot.Limit != 4 {
		t.Fatal(got, e)
	}
	topic, e := s.OpenBotConversation(bot.ID)
	if e != nil {
		t.Fatal(e)
	}
	c := PlanIntent{ID: uid(), ConversationID: topic.ID, BotID: bot.ID, Text: "这次让 Codex 分析 25761008 导出失败"}
	if _, e = s.db.Exec("INSERT INTO bot_messages(id,conversation,kind,body) VALUES(?,?,'user',?)", c.ID, topic.ID, c.Text); e != nil {
		t.Fatal(e)
	}
	m := coordinator{input: c, host: s, bot: bot.ID, conversation: topic.ID, project: bot.ProjectID, sources: botSources(c.Text), run: uid()}
	_, e = m.createTasks(encode(object{"workerRequest": "Codex", "Tasks": []Task{{Title: "25761008", Reason: "导出", Sources: []int{1}, Checks: []string{"核对导出日志"}}}}))
	if e != nil {
		t.Fatal(e)
	}
	decisions, e := s.BotDecisions()
	if e != nil || len(decisions) != 1 || decisions[0].Topic != topic.ID {
		t.Fatal(decisions, e)
	}
	b := m.newPlan
	r, e := s.ApprovePlan(Approval{BatchID: b.ID, Revision: b.Revision, Mode: "read", Workers: map[string]string{b.Tasks[0].ID: "codex"}})
	if e != nil || r.Tasks[0].Once == nil || !r.Tasks[0].Once.Confirmed || r.Tasks[0].Routing.Agent != "codex" || r.Tasks[0].Once.IntentRef != c.ID {
		t.Fatal(e, r)
	}
	receipt, err := m.dispatchTasks(encode(object{"batchId": b.ID, "instruction": c.Text, "intentRef": c.ID, "selectedTaskIds": selectedTasks(b, nil), "expectedRevision": b.Revision, "planVersion": b.Version}))
	if err != nil || receipt["status"] != "alreadyTracked" || receipt["revision"] != r.Revision {
		t.Fatal(err, receipt)
	}
}

func TestTaskTransferReceipt(t *testing.T) {
	s, err := open(t.TempDir(), nil)
	if err != nil {
		t.Fatal(err)
	}
	defer Close(s)
	check := func(e error) {
		t.Helper()
		if e != nil {
			t.Fatal(e)
		}
	}
	p := useDefaultProject(t, s)
	bot := ProjectBot{ID: uid(), Name: "巡检", Revision: 1, ProjectID: p.ID, Program: "codex", HostAgent: "codex", Limit: 3}
	_, err = s.db.Exec("INSERT INTO project_bots VALUES(?,?,1,?)", bot.ID, bot.ProjectID, string(encode(bot)))
	check(err)
	topic, err := s.OpenBotConversation(bot.ID)
	check(err)
	a := newSession()
	a.ID, a.TaskID, a.BatchID, a.ProjectID, a.Directory, a.Program, a.Thread, a.State = uid(), uid(), uid(), p.ID, p.Directory, "dsh", uid(), "ready"
	a.Installation.Agent = "dsh"
	b := Batch{Contract: 1, ID: a.BatchID, ProjectID: p.ID, BotID: bot.ID, ConversationID: topic.ID, Version: 1, State: "running", Authorization: uid(), Mode: "read", Sources: []string{"25761008 导出失败"}}
	item := Task{ID: a.TaskID, State: "running", Title: "导出失败", Mode: "read", Agent: "dsh", Program: "dsh", SessionID: a.ID, ExecutionID: uid(), Sources: []int{1}, Checks: []string{"定位超时"}}
	b.grantTask(&item, []string{item.ID}, "approval", uid())
	item.Attempt = b.attempt(item)
	item.Handoff = &TaskTransfer{ID: uid(), Source: item.Attempt, Session: a.ID, Stage: "stopping", From: item.Agent, Agent: "codex", Model: "new-model", Program: "codex"}
	b.Tasks = []Task{item}
	check(s.saveBatch(&b))
	s.sessions[a.ID] = a
	a.states = map[string]string{item.ExecutionID: "stopped"}
	tx, err := s.db.Begin()
	check(err)
	defer tx.Rollback()
	_, err = tx.Exec("INSERT INTO executions VALUES(?,?,?,?,?,?,1)", item.ExecutionID, p.ID, a.ID, item.ID, uid(), "stopped")
	check(err)
	check(a.recordState(tx, item.ExecutionID, "stopped", 1))
	check(a.finishTask(tx))
	check(tx.Commit())
	r := TransferRequest{BatchID: b.ID, TaskID: item.ID, Attempt: item.Attempt, ID: item.Handoff.ID}
	view, err := s.PreviewTaskTransfer(r)
	check(err)
	if view.Key == "" || view.Directory != p.Directory {
		t.Fatal(view)
	}
	b, err = batchFrom(s.db, b.ID)
	check(err)
	x := &b.Tasks[0]
	original := x.Ticket.ID
	restore := *x
	h := *restore.Handoff
	restore.Handoff = &h
	restore.restartTransfer(&b, true, "dsh", "dsh", "", "")
	if !b.eligible(restore) || restore.Mandate.ID != item.Mandate.ID || restore.SessionID != a.ID {
		t.Fatal(restore)
	}
	x.restartTransfer(&b, false, "codex", "codex", "new-model", "")
	check(s.saveBatch(&b))
	b, err = batchFrom(s.db, b.ID)
	check(err)
	x = &b.Tasks[0]
	if x.Ticket.ID != original || !b.eligible(*x) || x.Previous[0] != a.ID || x.Agent != "codex" || x.Mandate.ID == item.Mandate.ID || x.Routing.Fixed != "new-model" {
		t.Fatal(x)
	}
	if b.Notice != waitingForTransfer {
		t.Fatal(b.Notice)
	}
	x.State = "running"
	x.Handoff.Stage = "transferred"
	b.refreshTransferNotice()
	if b.Notice != "" {
		t.Fatal(b.Notice)
	}
}

func TestTransferManagedWorktree(t *testing.T) {
	root := t.TempDir()
	repo := filepath.Join(root, "project")
	if err := os.Mkdir(repo, 0700); err != nil {
		t.Fatal(err)
	}
	for _, cmd := range [][]string{{"init", "-b", "main"}, {"-c", "user.name=Argus", "-c", "user.email=argus@example.invalid", "commit", "--allow-empty", "-m", "base"}} {
		if _, e := gitAt(repo, cmd...); e != nil {
			t.Fatal(e)
		}
	}
	s, e := open(root, nil)
	if e != nil {
		t.Fatal(e)
	}
	defer Close(s)
	p, e := s.register(repo)
	if e != nil {
		t.Fatal(e)
	}
	a := newSession()
	a.Directory, a.ProjectID, a.TaskID, a.TaskBranch = repo, p.ID, uid(), "fix/transfer"
	head, e := gitAt(repo, "rev-parse", "HEAD")
	if e != nil {
		t.Fatal(e)
	}
	if e = s.createTree(a, &Change{Commit: head}); e != nil {
		t.Fatal(e)
	}
	if e = os.WriteFile(filepath.Join(a.Workspace, "draft.txt"), []byte("保留已有成果"), 0600); e != nil {
		t.Fatal(e)
	}
	x := Task{ID: a.TaskID, Workspace: a.Workspace, TreeKey: a.TreeKey, Mode: "verify", Branch: a.TaskBranch, Agent: "dsh", Program: "dsh", Lease: &TreeLease{Owner: a.TaskID, Key: a.TreeKey, Branch: a.TaskBranch, State: "ready", Path: a.Workspace}, Handoff: &TaskTransfer{ID: uid(), Stage: "review"}}
	b := Batch{ID: uid(), Contract: 1, ProjectID: p.ID, Version: 1}
	b.grantTask(&x, []string{x.ID}, "approval", uid())
	tree, e := transferTree(x)
	if e != nil {
		t.Fatal(e)
	}
	x.restartTransfer(&b, false, "codex", "codex", "new-model", tree)
	b.Tasks = []Task{x}
	if err := s.prepareTaskTree(&b, 0, repo); err != nil {
		t.Fatal(err)
	}
	after, e := transferTree(b.Tasks[0])
	if e != nil || tree == "" || tree != after || !b.permits(x) {
		t.Fatal(e)
	}
}

func TestQualifiedAnalysisReceipt(t *testing.T) {
	const body = "证据：同秒多单且无第二排序字段。\n可能原因（推断）：同秒记录顺序不确定。\n验证办法（建议）：增加唯一键后反复翻页。\n分析状态：已分析"
	if state, txt := assessAnalysis(body); state != "analyzed" || txt != body {
		t.Fatal(state, txt)
	}
}
