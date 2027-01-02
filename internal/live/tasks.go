package live

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"strings"
)

type BatchAction struct {
	Files                         []Attachment `json:",omitempty"`
	BatchID, Action, Text, TaskID string
	Revision                      int
}

func (s *Service) batchesLocked() ([]Batch, error) {
	rows, e := s.db.Query("SELECT data FROM bot_batches WHERE json_extract(data,'$.State') IN ('running','paused') ORDER BY rowid")
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	var list []Batch
	for rows.Next() {
		var b Batch
		var raw []byte
		if rows.Scan(&raw) != nil || json.Unmarshal(raw, &b) != nil {
			return nil, unavailable
		}
		list = append(list, b)
	}
	return list, rows.Err()
}
func (s *Service) restartBatches() error {
	if _, err := s.db.Exec("UPDATE bot_effects SET state='unknown', data=json_set(data,'$.State','unknown','$.Note','执行中断 · 仅回读') WHERE state='sending'"); err != nil {
		return err
	}
	if _, err := s.db.Exec("UPDATE bot_actions SET state='review' WHERE state IN ('queued','sending','sent')"); err != nil {
		return err
	}
	if _, err := s.db.Exec("UPDATE bot_assignments SET state='interrupted' WHERE state='active'"); err != nil {
		return err
	}
	if _, err := s.db.Exec("UPDATE bot_routes SET state='review' WHERE state IN ('queued','sending')"); err != nil {
		return err
	}
	list, e := s.batchesLocked()
	if e != nil {
		return e
	}
	for _, b := range list {
		for i := range b.Tasks {
			t := &b.Tasks[i]
			if a := s.sessions[t.SessionID]; a != nil && a.TaskID == t.ID && t.Review != nil {
				a.WorkerReview = t.Review
			}
			if t.reviewing() {
				v := t.Review
				v.Version++
				if v.Pending == "git" {
					v.Delivery = "unknown"
				} else {
					v.Validation = "unconfirmed"
				}
				v.Pending = ""
				v.Note = "执行中断，请核对上次结果，未重发"
				t.Summary = v.Note + "\n" + t.Summary
				if b.State != "running" {
					if e = s.saveBatch(&b); e != nil {
						return e
					}
				}
			}
		}
		if b.State == "running" {
			b.State = "paused"
			b.Notice = "已重启，请核对进度后继续"
			if e = s.saveBatch(&b); e != nil {
				return e
			}
		}
	}
	return nil
}
func (s *Service) ownSources(p Project, lines []string) error {
	for _, line := range lines {
		for _, other := range s.projects {
			if other.ID != p.ID && other.Name != p.Name && strings.Contains(strings.ToLower(line), strings.ToLower(other.Name)) {
				return errors.New("含其他项目的标题，请切换 Bot 处理")
			}
		}
	}
	return nil
}
func (s *Service) ControlBatch(c BatchAction) (Batch, error) {
	return s.controlBatch(c, nil)
}
func (s *Service) controlBatch(c BatchAction, input *PlanIntent) (Batch, error) {
	if c.Action == "cancel" || c.Action == "replace" || c.Action == "recheck" {
		return s.taskChoice(c)
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return Batch{}, unavailable
	}
	b, e := batchFrom(s.db, c.BatchID)
	if e != nil || b.Revision != c.Revision || b.Authorization == "" {
		return Batch{}, stale
	}
	p, e := s.botProject(b.ProjectID)
	if e != nil {
		return Batch{}, e
	}
	b.Notice = ""
	before := len(b.Tasks)
	switch c.Action {
	case "integrate":
		return s.integrate(b, p, c.Text)
	case "group":
		if e = b.groupReads(); e != nil {
			return Batch{}, e
		}
	case "start":
		if b.State != "approved" && b.State != "paused" {
			return Batch{}, stale
		}
		b.State = "running"
		for _, t := range b.Tasks {
			if t.State == "unavailable" {
				s.watchWorker(b.ID, t.ID, t.Agent)
			}
		}
	case "pause":
		if b.State != "running" {
			return Batch{}, stale
		}
		b.State = "paused"
	case "verify", "retry", "link", "supplement":
		if c.Action == "retry" {
			for _, t := range b.Tasks {
				if t.ID == c.TaskID && t.transferring() {
					return Batch{}, stale
				}
				if t.ID != c.TaskID || t.State != "interrupted" {
					continue
				}
				a := s.sessions[t.SessionID]
				if a == nil || a.TaskID != t.ID || a.BatchID != b.ID || a.ExecutionID != "" || a.PendingNative || a.unconfirmed() || a.waiting() || len(a.Queue) > 0 {
					return Batch{}, errors.New("上次投递状态待核实，请先检查子会话，未重复派发")
				}
			}
		}
		if c.Action == "link" {
			if e = s.ownSources(p, []string{c.Text}); e != nil {
				return Batch{}, e
			}
		}
		if e = b.amend(c); e != nil {
			return Batch{}, e
		}
	case "append":
		if strings.TrimSpace(c.Text) == "" || len(c.Text) > 32000 {
			return Batch{}, stale
		}
		var lines []string
		for _, line := range strings.Split(c.Text, "\n") {
			if v := strings.TrimSpace(line); v != "" {
				lines = append(lines, v)
			}
		}
		if len(lines)+len(b.Sources) > 100 {
			return Batch{}, errors.New("请新建批次继续")
		}
		if e = s.ownSources(p, lines); e != nil {
			return Batch{}, e
		}
		for _, line := range lines {
			id := uid()
			b.Sources = append(b.Sources, line)
			worker, path := b.executor(Task{})
			b.Tasks = append(b.Tasks, Task{Agent: worker, Program: path, ID: id, Title: line, Reason: "明确追加的只读分析", State: "ready", Mode: "read", Sources: []int{len(b.Sources)}, Checks: []string{"给出原因和建议"}, Branch: "fix/argus-" + strings.ToLower(id[:12])})
		}
		if b.State == "done" {
			b.State = "running"
		}
	default:
		return Batch{}, stale
	}
	if len(b.Tasks) > before {
		ids := []string{}
		for _, t := range b.Tasks[before:] {
			ids = append(ids, t.ID)
		}
		ref := uid()
		for i := before; i < len(b.Tasks); i++ {
			b.grantTask(&b.Tasks[i], ids, c.Action, ref)
		}
	}
	if input != nil {
		b.confirmRead(input)
		b.messageID, b.message = input.ID, input.Text
	}
	if e = s.saveBatch(&b); e != nil {
		return Batch{}, e
	}
	s.wake()
	return b, nil
}

// wake runs under s.mu. One dispatcher drains available work without polling.
func (s *Service) wake() {
	s.signalBot()
	if s.scheduling || s.closed || s.broken || !s.loaded {
		return
	}
	s.scheduling = true
	s.wg.Add(1)
	go s.dispatchReady()
}
func (b *Batch) dispatchCard() *DispatchCard {
	if b == nil || b.launch == 0 {
		return nil
	}
	t := b.Tasks[b.launch-1]
	card := &DispatchCard{Requirement: readGoal}
	if t.Requirement != "" {
		card.Requirement += " 本轮补充：" + t.Requirement
	}
	for j, n := range t.Sources {
		var q string
		if j < len(t.Facts) {
			q = t.Facts[j]
		}
		line := b.Sources[n-1]
		card.Originals = append(card.Originals, line)
		card.Sources = append(card.Sources, singleMaterial(line, q))
		card.Checks = append(card.Checks, singleMaterial(t.Checks[j], ""))
	}
	for _, n := range t.Depends {
		if summary := b.Tasks[n-1].Summary; summary != "" {
			card.Dependencies = append(card.Dependencies, summary)
		}
	}
	if h := t.Handoff; h != nil && (h.Stage == "queued" || h.Stage == "restoring") {
		card.Requirement += "\n交接资料（按原授权继续，补充说明中用户要求的答复内容须一并给出）：" + transferContent(t)
	}
	if t.Rule != nil {
		card.Decision = t.Rule.Answers["rule"]
	}
	return card
}
func (b Batch) eligible(t Task) bool {
	if t.State != "ready" || !b.permits(t) {
		return false
	}
	for _, n := range t.Depends {
		state := b.Tasks[n-1].State
		if b.Tasks[n-1].reviewing() || state != "analyzed" && state != "verified" && state != "scoped" {
			return false
		}
	}
	return true
}
func (s *Service) nextLocked() (Batch, Command, bool) {
	if s.closed || s.broken {
		return Batch{}, Command{}, false
	}
	list, e := s.batchesLocked()
	if e != nil {
		return Batch{}, Command{}, false
	}
	counts := map[string]int{}
	for _, b := range list {
		for _, t := range b.Tasks {
			if s.takesSlot(t) {
				counts[b.BotID]++
			}
		}
	}
	for _, b := range list {
		if b.State != "running" {
			continue
		}
		bot, err := s.bot(b.BotID)
		if bot.Limit == 0 {
			bot.Limit = 3
		}
		if counts[b.BotID] >= bot.Limit {
			continue
		}
		if err != nil {
			continue
		}
		p, err := s.botProject(b.ProjectID)
		if err != nil {
			b.Notice = err.Error()
			b.State = "paused"
			s.saveBatch(&b)
			continue
		}
		if !s.claimValid(b) {
			b.Notice = "接手规则已变更，请核对独立任务"
			b.State = "paused"
			s.saveBatch(&b)
			continue
		}
		next := -1
		for j, u := range b.Tasks {
			if b.eligible(u) && (next < 0 || u.Requeued < b.Tasks[next].Requeued) {
				next = j
			}
		}
		for i, t := range b.Tasks {
			if next != i {
				continue
			}
			if !b.eligible(t) {
				continue
			}
			b.launch = i + 1
			b.workerPreference = bot.Worker.Prompt
			prompt := b.dispatchCard().prompt(p.Name, bot.Worker.Prompt)
			if t.Requeued > 0 {
				prompt += "\n上次执行记录：" + t.Summary + "。保留已有修改。"
			}
			if t.Rule != nil {
				prompt += "\n已确认业务选择：" + t.Rule.Answers["rule"]
			}
			worker, path := b.executor(t)
			if h := t.Handoff; h != nil && h.Stage == "restoring" {
				return b, Command{ID: uid(), Action: "send", Session: t.SessionID, Directory: p.Directory, ProjectID: p.ID, Agent: worker, Program: path, Text: "继续被暂停的原任务，保留已有修改与原验收点。按原授权完成并回报。", expectedTask: t.ID, expectedRevision: b.Revision, restoreTask: &b}, true
			}
			return b, Command{ID: uid(), Action: "new", ProjectID: p.ID, Directory: p.Directory, Agent: worker, Program: path, Text: prompt}, true
		}
	}
	return Batch{}, Command{}, false
}
func (s *Service) dispatchReady() {
	defer s.wg.Done()
	for {
		s.mu.Lock()
		if c, ok := s.nextGoalAction(); ok {
			s.mu.Unlock()
			if c.ID != "" {
				if _, err := s.Dispatch(c); err != nil {
					s.mu.Lock()
					if !s.closed {
						if a := s.sessions[c.Session]; a != nil {
							_, _ = s.db.Exec("INSERT OR IGNORE INTO bot_messages(id,conversation,kind,body,ref) SELECT ?,conversation,'activity','复核补充未能投递，请查看原任务',batch FROM bot_wakes WHERE id=?", c.ID, c.goalReview)
						}
					}
					s.mu.Unlock()
				}
			}
			continue
		}
		if c, id := s.nextCorrection(); id != "" {
			s.mu.Unlock()
			_, err := s.Dispatch(c)
			s.mu.Lock()
			if !s.closed {
				state := "sent"
				if err != nil {
					state = "review"
				}
				s.finishContinuation(id, state)
			}
			s.mu.Unlock()
			continue
		}
		if c, receipt := s.nextExplanation(); receipt != "" {
			s.mu.Unlock()
			_, err := s.Dispatch(c)
			s.mu.Lock()
			state := "sent"
			if err != nil {
				state = "review"
			}
			if !s.closed {
				_, _ = s.db.Exec("UPDATE bot_routes SET state=? WHERE receipt=? AND state='sending'", state, receipt)
			}
			s.mu.Unlock()
			continue
		}
		b, c, ok := s.nextLocked()
		if !ok {
			s.scheduling = false
			s.mu.Unlock()
			return
		}
		s.mu.Unlock()
		e := s.prepareTaskTree(&b, b.launch-1, c.Directory)
		if t := b.Tasks[b.launch-1]; e == nil && t.Handoff != nil && (t.Handoff.Stage == "queued" || t.Handoff.Stage == "restoring") {
			if tree, err := transferTree(t); err != nil || tree != t.Handoff.Tree {
				e = baselineChanged
			}
		}
		if e == nil {
			if c.restoreTask != nil {
				_, e = s.dispatch(c, nil)
			} else {
				_, e = s.dispatch(c, &b)
			}
		}
		if e != nil {
			s.mu.Lock()
			if !s.broken && !s.closed {
				current, err := batchFrom(s.db, b.ID)
				if err == nil && current.Revision == b.Revision {
					t := &current.Tasks[b.launch-1]
					if t.Mode == "read" && t.SessionID == "" {
						t.State = "unavailable"
						s.watchWorker(current.ID, t.ID, t.Agent)
					} else {
						if current.Contract == 1 && t.SessionID == "" {
							t.State = "unavailable"
							t.Summary = e.Error()
						} else {
							current.State = "paused"
						}
					}
					current.Notice = e.Error()
					if s.saveBatch(&current) != nil {
						s.broken = true
					}
				}
			}
			s.mu.Unlock()
		}
	}
}
func (a *session) finishTask(tx *sql.Tx) error {
	if a.TaskID == "" || len(a.states) == 0 {
		return nil
	}
	b, e := batchFrom(tx, a.BatchID)
	if e != nil {
		return e
	}
	for i := range b.Tasks {
		t := &b.Tasks[i]
		if t.ID != a.TaskID || t.SessionID != a.ID {
			continue
		}
		if t.Context != nil && t.Context.ExecutionID == t.ExecutionID {
			t.Context.Thread = a.Thread
			t.Context.Model = a.Model
			t.Context.Workspace = a.Workspace
		}
		outcome, ok := a.states[t.ExecutionID]
		if !ok {
			return nil
		}
		if a.Workspace != "" && t.Workspace == "" {
			t.Workspace = a.Workspace
			t.TreeKey = a.TreeKey
			if e = b.save(tx); e != nil {
				return e
			}
		}
		result, matched, err := a.verifiedResult(tx, b, *t, outcome)
		if err != nil {
			return err
		}
		if !matched {
			var recorded int
			if err := tx.QueryRow("SELECT count(*) FROM execution_results WHERE execution_id=?", t.ExecutionID).Scan(&recorded); err != nil {
				return err
			}
			if recorded == 0 {
				return nil
			}
		}
		if !matched {
			t.State = "checking"
			b.Notice = "已收到回报，执行与证据待核实，未重新派发"
			return b.save(tx)
		}
		if t.ResultID == result {
			return nil
		}
		t.ResultID = result
		t.State = "interrupted"
		t.Summary = outcome
		if h := t.Handoff; h != nil && h.Stage == "stopping" && h.Source == t.Attempt {
			h.Stage = "notStopped"
			if (outcome == "stopped" || outcome == "interrupted") && !a.PendingNative {
				h.Stage = "review"
				t.Stage = "待确认移交"
				t.Summary = "原执行者已停止，等待核对交接内容"
				h.Record = "未收到已核实的完成结果，请从原验收点继续。"
				for j := len(a.Items) - 1; j >= 0; j-- {
					m := a.Items[j]
					if m.ExecutionID == t.ExecutionID && m.Role == "assistant" && m.Text != "" {
						h.Record = taskBrief(m.Text)
						break
					}
				}
			}
		}
		if issue := a.ConnectionIssue; issue != nil && issue.Execution == t.ExecutionID && issue.Unsent {
			t.Stage = "未发送"
			t.Summary = issue.Notice()
			b.Notice = t.Summary
		}
		if a.PendingNative {
			t.State = "unconfirmed"
			t.Summary = "原生队列待核实，未重发"
		}
		if outcome == "scoped" || outcome == "failed" && len(a.Changes) > 0 && a.Changes[len(a.Changes)-1].Tests != nil && a.Changes[len(a.Changes)-1].ExecutionID == t.ExecutionID {
			x := a.Changes[len(a.Changes)-1]
			if outcome == "scoped" {
				t.State = "scoped"
			}
			t.Summary = x.Tests.Note + " · " + x.Path
		}
		if outcome == "verified" {
			t.State = "verified"
			x := a.Changes[len(a.Changes)-1]
			t.Summary = "测试通过 · " + x.Path + "\n" + x.Summary
			t.Review = &WorkerReview{Edited: true, Version: 1, Result: result, Validation: "passed", Delivery: "none"}
			t.requestDelivery()
		}
		if outcome == "completed" {
			for j := len(a.Items) - 1; j >= 0; j-- {
				m := a.Items[j]
				if m.ExecutionID == t.ExecutionID && m.Role == "assistant" && m.State == "complete" {
					t.State, t.Summary = a.assessWorker(t, m.Text)
					if t.Readback != t.ExecutionID {
						t.reviewExecution(a)
					}
					a.WorkerReview = t.Review
					break
				}
			}
		}
		b.settle()
		return b.save(tx)
	}
	return nil
}
func (s *Service) AskBot(c BatchAction) (string, error) {
	s.mu.Lock()
	if s.closed || s.broken {
		s.mu.Unlock()
		return "", unavailable
	}
	b, e := batchFrom(s.db, c.BatchID)
	if e != nil || strings.TrimSpace(c.Text) == "" {
		s.mu.Unlock()
		return "", stale
	}
	bot, e := s.bot(b.BotID)
	s.mu.Unlock()
	if e != nil || bot.ProjectID != b.ProjectID {
		return "", stale
	}
	// Legacy question calls may read project facts but never open a project terminal.
	history, e := s.BotBatches(b.BotID)
	if e != nil {
		return "", e
	}
	text, _ := describeTasks(history, c.Text)
	return text, nil
}

// ConfigureExport is installed by the native host, never by web content.
func ConfigureExport(s *Service, pick func() (string, error)) { s.export = pick }
func (s *Service) BatchReport(id string, rev int, save bool) (string, error) {
	return s.batchReport(id, rev, save, nil)
}
func (s *Service) SaveBatchPreview(id string, rev int, visible string) (string, error) {
	return s.batchReport(id, rev, true, &visible)
}
func (s *Service) batchReport(id string, rev int, save bool, expected *string) (string, error) {
	s.mu.Lock()
	if s.closed || s.broken {
		s.mu.Unlock()
		return "", unavailable
	}
	b, e := batchFrom(s.db, id)
	if e != nil || b.Revision != rev {
		s.mu.Unlock()
		return "", stale
	}
	var text strings.Builder
	project := b.ProjectID
	for _, p := range s.projects {
		if p.ID == project {
			project = p.Name
			break
		}
	}
	fmt.Fprintf(&text, "# 项目结果 · %s\n\n%d 条来源 · %d 项任务 · v%d · 批次修订 %d\n", project, len(b.Sources), len(b.Tasks), b.Version, b.Revision)
	for _, t := range b.Tasks {
		status := map[string]string{"deferred": "暂缓", "scoped": "相关通过 · 待集成", "verified": "已验证", "analyzed": "已分析", reviewState: "分析待核对", "ready": "待派发", "decision": "等待决定", "scope": "核对范围", "running": "执行中", "interrupted": "中断", "unconfirmed": "待核实"}[t.State]
		if t.State == "verified" {
			status = fmt.Sprintf("修订 %d 已验证 %d 条，待核对 %d 条", t.ScopeRevision, t.ScopeCount, len(t.Sources)-t.ScopeCount)
		}
		if a := s.sessions[t.SessionID]; t.State == "running" && a != nil && a.waiting() {
			status = "等待决定"
		}
		fmt.Fprintf(&text, "\n## %s\n\n%s\n", t.Title, status)
		if t.Rule != nil && t.Question != "" {
			answer := t.Rule.Answers["rule"]
			if answer == "" {
				answer = "待决定"
			}
			fmt.Fprintf(&text, "\n%s · %s\n", t.Question, answer)
		}
		worker, _ := b.executor(t)
		fmt.Fprintf(&text, "\n执行者 %s · 授权上限 %s", worker, t.Mode)
		if a := s.sessions[t.SessionID]; a != nil {
			fmt.Fprintf(&text, " · %s · %s", a.Version, a.Model)
		}
		text.WriteByte('\n')
		for j, k := range t.Sources {
			tag := ""
			if t.State == "verified" {
				tag = "已验证 · "
				if j >= t.ScopeCount {
					tag = "待核对 · "
				}
			}
			fmt.Fprintf(&text, "\n- %s%s · %s\n", tag, b.Sources[k-1], t.Checks[j])
		}
		if t.pending() {
			text.WriteString("\n以下结果和交付仅覆盖原验证范围。\n")
		}
		answer := t.Summary
		if t.State == "ready" || t.State == "running" {
			answer = ""
		}
		if a := s.sessions[t.SessionID]; a != nil && t.State == "analyzed" {
			for j := len(a.Items) - 1; j >= 0; j-- {
				m := a.Items[j]
				if m.ExecutionID == t.ExecutionID && m.Role == "assistant" && m.State == "complete" {
					answer = m.Text
					break
				}
			}
		}
		fmt.Fprintf(&text, "\n%s\n", answer)
		if a := s.sessions[t.SessionID]; a != nil {
			if a.Ship != nil {
				fmt.Fprintf(&text, "\n交付 · %s · %s · %s · %s\n", a.Ship.Note, a.Ship.Commit, a.Ship.Push, a.Ship.MR)
			}
			for _, x := range a.Changes {
				fmt.Fprintf(&text, "\n%s · v%d · %s\n", x.Path, x.Version, x.State)
				if x.Tests != nil {
					text.WriteString(x.Tests.description())
				}
				if x.Exit != nil {
					fmt.Fprintf(&text, "测试退出码 %d\n", *x.Exit)
				}
			}
		}
	}
	for _, v := range b.Integrations {
		fmt.Fprintf(&text, "\n## 集成验证 · %s\n\n%s · %v · 回执 %v\n", v.Note, v.Commit, v.Titles, v.Results)
		if v.Full != nil {
			fmt.Fprintf(&text, "%s · 退出码 %d · 通过 %d · 失败 %v\n", v.Full.Command, v.Full.Exit, v.Full.Passed, v.Full.Failed)
		}
	}
	text.WriteString("\n## 追溯信息\n\n批次 " + b.ID + "\n")
	for _, t := range b.Tasks {
		fmt.Fprintf(&text, "\n- %s · 会话 %s · 回执 %s", t.Title, t.SessionID, t.ResultID)
	}
	picker := s.export
	s.mu.Unlock()
	if !save {
		return text.String(), nil
	}
	if expected != nil && *expected != text.String() {
		return "", errors.New("结果已更新，请核对新预览后保存")
	}
	if picker == nil {
		return "", unavailable
	}
	path, e := picker()
	if e != nil || path == "" {
		return "", e
	}
	if !strings.HasSuffix(strings.ToLower(path), ".md") {
		return "", errors.New("请选择 Markdown 文件")
	}
	f, e := os.OpenFile(path, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
	if e != nil {
		return "", errors.New("请选择新的文件名")
	}
	_, e = f.WriteString(text.String())
	err := f.Close()
	if e != nil || err != nil {
		return "", errors.New("导出未完成")
	}
	return path, nil
}

// The journal is a reading aid. Keep the complete Markdown report on the worker.
func taskBrief(text string) string {
	fence := ""
	for _, raw := range strings.Split(text, "\n") {
		line := strings.TrimSpace(raw)
		if fence != "" {
			if strings.HasPrefix(line, fence) {
				fence = ""
			}
			continue
		}
		if strings.HasPrefix(line, "```") || strings.HasPrefix(line, "~~~") {
			fence = line[:3]
			continue
		}
		if line == "" || strings.HasPrefix(line, "# ") || strings.HasPrefix(line, "##") || strings.Contains(line, "|") || strings.HasPrefix(line, "![") {
			continue
		}
		line = strings.TrimSpace(strings.TrimLeft(line, "-*•> "))
		line = strings.NewReplacer("**", "", "`", "", "__", "").Replace(line)
		if line == "" {
			continue
		}
		runes := []rune(line)
		if len(runes) > 100 {
			return string(runes[:100]) + "…"
		}
		return line
	}
	return ""
}

func describeTasks(history []Batch, question string) (string, string) {
	var first, decision string
	var multiple bool
	var lines []string
	byNumber := issueNumber.MatchString(question)
	wantPending := includes(question, "待答", "等我", "需要我")
	labels := map[string]string{"candidate": "待确认", "running": "分析中", "analyzed": "已分析", reviewState: "分析待核对", "checking": "待核实", "ready": "待派发", "decision": "需要你决定", "deferred": "暂缓", "unavailable": "等待执行者", "verified": "已验证", "scoped": "相关通过，待集成", "interrupted": "已中断", "cancelled": "已取消", "blocked": "等待依赖", "queued": "排队中", "waiting": "待确认"}
	for _, item := range history {
		for _, t := range item.Tasks {
			if byNumber && !item.references(t, question) {
				continue
			}
			if wantPending && t.State != "decision" && t.State != "waiting" && t.State != "candidate" && t.State != "scope" {
				continue
			}
			if first == "" {
				first = item.ID
			} else if first != item.ID {
				multiple = true
			}
			if decision == "" && t.State == "decision" {
				decision = item.ID
			}
			state := labels[t.State]
			if state == "" {
				state = t.State
			}
			if t.pending() {
				state = "新增范围待核对"
			}
			entry := strings.Join(strings.Fields(t.Title), " ") + " · " + state
			if summary := taskBrief(t.Summary); summary != "" {
				entry += "\n" + summary
			}
			lines = append(lines, entry)
		}
	}
	if len(lines) == 0 {
		if wantPending {
			return "项目任务记录中没有匹配的待答项。若有待确认操作，请查看决定卡片。", ""
		}
		if byNumber {
			return "项目任务记录中未找到该单号。", ""
		}
		return "当前尚无已记录的任务。", ""
	}
	if multiple {
		first = ""
	}
	if wantPending && decision != "" {
		first = decision
	}
	return fmt.Sprintf("项目任务记录 · %d 项\n• %s", len(lines), strings.Join(lines, "\n• ")), first
}
