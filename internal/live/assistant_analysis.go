package live

import (
	"database/sql"
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"time"
)

// An analysis is an ephemeral restricted turn. Never insert it in live_sessions,
// bot_conversations or the user's native session list.
type assistantRun struct {
	spans                          map[string]sourceSpan
	verified                       int
	origins                        map[string]map[string]bool
	id, project, session, question string
	config                         AssistantConfig
	refs                           []*subjectEvidence
	sources                        []ProjectSource
	reads                          []string
	bytes                          int
	reviewed                       map[string]bool
	timeout                        *time.Timer
}

func (h *projectHelper) stop(s *Service) {
	h.library.cancelled.Store(true)
	h.cancelRun(s)
	if h.reviewTimer != nil {
		h.reviewTimer.Stop()
	}
	if h.timer != nil {
		h.timer.Stop()
	}
}
func (h *projectHelper) cancelRun(s *Service) {
	if r := h.run; r != nil {
		if r.timeout != nil {
			r.timeout.Stop()
		}
		if a := s.sessions[r.session]; a != nil {
			delete(s.sessions, r.session)
			if a.link != nil {
				a.link.cancel()
			}
			if a.checkCancel != nil {
				a.checkCancel()
			}
		}
	}
}

func (s *Service) scheduleHelper(id string, h *projectHelper) {
	if !h.config.contextEnabled() || len(h.completed) == 0 {
		return
	}
	if h.run != nil {
		h.pending = true
		return
	}
	if h.timer != nil {
		return
	}
	h.timer = time.AfterFunc(450*time.Millisecond, func() {
		s.mu.Lock()
		defer s.mu.Unlock()
		if s.closed || s.broken || s.helpers[id] != h {
			return
		}
		h.timer = nil
		if h.run != nil {
			h.pending = true
			return
		}
		if h.config.contextEnabled() && h.config.Mode == "assist" {
			if _, err := s.beginAnalysis(id, h, ""); err != nil {
				h.completed = nil
				h.problem = "未能启动复核，请核对项目配置后重试"
				s.helperChanged(id)
			}
		}
	})
}
func (s *Service) AskProjectAssistant(id string, revision int64, question string) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	question = strings.TrimSpace(question)
	h := s.helpers[id]
	if s.closed || s.broken || h == nil || !h.config.contextEnabled() || h.config.Revision != revision || question == "" || len(question) > 12000 {
		return "", stale
	}
	if h.run != nil {
		return "", errors.New("正在核对项目进展，请稍候")
	}
	return s.beginAnalysis(id, h, question)
}

func pendingExcerpt(x *subjectEvidence) string {
	if x.Status == "wait" {
		return reportExcerpt(x.Summary)
	}
	return ""
}
func (s *Service) beginAnalysis(id string, h *projectHelper, q string) (string, error) {
	p, e := s.botProject(id)
	if e != nil {
		return "", e
	}
	r := &assistantRun{id: uid(), project: id, config: h.config, question: q}
	if !h.config.contextEnabled() {
		return "", stale
	}
	inputs := []object{}
	r.reviewed = map[string]bool{}
	for _, x := range s.subjects(id) {
		if q == "" {
			if h.completed[x.ID] != x.execution || x.result == "" || x.Followed || x.answer == "" {
				continue
			}
			// Only consume this wake-up. pending/<session> remains durable
			// until the review and its evidence have committed.
			delete(h.completed, x.ID)
			var n int
			if s.db.QueryRow("SELECT count(*) FROM assistant_reviews WHERE project=? AND session=? AND evidence=?", id, x.ID, x.Version).Scan(&n) != nil {
				continue
			}
			if n > 0 {
				_, _ = s.db.Exec("DELETE FROM assistant_activity WHERE project=? AND id=? AND data=?", id, "pending/"+x.ID, string(encode(pendingReview{x.ID, x.execution, h.config.Revision})))
				continue
			}
			if localEdit(s.sessions[x.ID], x) {
				if err := s.quietEdit(id, x, h.config.Revision); err != nil {
					h.problem = "未能保存静默记录"
				}
				s.helperChanged(id)
				continue
			}
			r.reviewed[x.ID] = true
		}
		if q == toolCheckQuestion {
			break
		}
		ref := r.sessionRef(x)
		inputs = append(inputs, object{"Ref": ref, "session": x.ID, "title": brief(reportExcerpt(x.Title)), "goal": x.Goal, "status": x.Phase, "reply": excerptRunes(x.answer, 480), "pending": pendingExcerpt(x)})
		if len(inputs) == 12 || q != "" && len(inputs) == 4 {
			break
		}
	}
	if q == "" {
		if len(inputs) == 0 {
			clear(h.completed)
			s.helperChanged(id)
			return "", nil
		}
		h.pending = len(h.completed) > 0
	}
	// A project-only turn still has one valid reference for reporting lack of evidence.
	r.refs = append(r.refs, &subjectEvidence{AssistantSubject: AssistantSubject{ID: "source/project/" + r.id, Title: "项目范围", Phase: "项目"}})
	context := object{"includeSynced": h.config.IncludeSynced, "project": reportExcerpt(p.Name), "root": ".", "projectRef": len(r.refs), "sessions": inputs, "question": q}
	if safeLine(p.Branch) && p.Branch != "" {
		context["branch"] = p.Branch
	}
	// Pinned locations are hints, not proof. The agent must re-read for a Ref.
	if rows, err := s.db.Query("SELECT data FROM assistant_activity WHERE project=? AND id LIKE 'pin/%' ORDER BY seq DESC LIMIT 8", id); err == nil {
		var pins []string
		for rows.Next() {
			var raw []byte
			var pin AssistantActivity
			if rows.Scan(&raw) == nil && json.Unmarshal(raw, &pin) == nil && len(pin.Sources) == 1 && allowedSource(pin.Sources[0].Path) {
				pins = append(pins, pin.Sources[0].location())
			}
		}
		rows.Close()
		if len(pins) > 0 && q != toolCheckQuestion {
			context["pinnedLocations"] = pins
		}
	}
	prompt := assistantInstructions
	if q == toolCheckQuestion {
		prompt = "ARGUS_PROJECT_CONTEXT_V1 仅调用一次 argus.list_files，query 为 README。无需查看内容，仅返回一条 fact 引用 projectRef。"
	} else if q == "" {
		prompt += "本次只分析刚结束的任务。结合既有实现、历史决策和仍在执行的任务判断是否有值得提醒的重复开发、关联影响或明确验证缺口。没有需干预的问题时仅简述事实。仅提出能改变下一步的建议，不复述方案，不写无需干预的建议。"
	}
	h.run = r
	h.problem = ""
	s.helperChanged(id)
	cmd := Command{ID: r.id, Agent: h.config.Agent, Program: h.config.Program, Model: h.config.Model, Action: "new", ProjectID: id, Directory: p.Directory, Text: prompt + "\n资料：" + string(encode(context)), analysis: r}
	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		err := s.checkAssistant(r.config)
		if err == nil {
			_, err = s.dispatch(cmd, nil)
		}
		if err != nil {
			s.mu.Lock()
			defer s.mu.Unlock()
			if !s.closed && s.helpers[id] == h && h.run == r {
				s.finishAnalysis(r, "", nil)
			}
		}
	}()
	return r.id, nil
}
func (s *Service) attachAnalysis(a *session, r *assistantRun) {
	a.analysis = r
	a.coordinator = &coordinator{host: s, project: r.project, run: a.ID, analysis: true}
	a.Planner = true
	a.Directory = ""
	r.session = a.ID
	r.timeout = time.AfterFunc(150*time.Second, func() {
		s.mu.Lock()
		defer s.mu.Unlock()
		if h := s.helpers[r.project]; !s.closed && h != nil && h.run == r {
			h.cancelRun(s)
			s.finishAnalysis(r, "", nil)
		}
	})
}

func (s *Service) recordAnalysis(a *session) {
	r := a.analysis
	if a.ExecutionID != "" && !a.waiting() {
		clear(a.dirty)
		return
	}
	if a.link != nil {
		a.link.cancel()
	}
	if a.checkCancel != nil {
		a.checkCancel()
	}
	delete(s.sessions, a.ID)
	if r.timeout != nil {
		r.timeout.Stop()
	}
	if h := s.helpers[r.project]; !s.closed && h != nil && h.run == r {
		body := ""
		if !a.waiting() && a.ExecutionID == "" && a.Model == r.config.Model {
			body = a.plannerText()
		}
		s.finishAnalysis(r, body, a.usage)
	}
}

func (s *Service) finishAnalysis(r *assistantRun, body string, usage *ContextUsage) {
	h := s.helpers[r.project]
	h.run = nil
	defer s.helperChanged(r.project)
	defer s.releaseFirstTurns()
	retry := h.pending
	h.pending = false
	if retry && h.config.Mode == "assist" {
		defer s.scheduleHelper(r.project, h)
	}
	var report citedReport
	var evidence []Evidence
	for _, x := range r.refs {
		evidence = append(evidence, Evidence{SessionID: x.ID, ExecutionID: x.execution, ResultID: x.result, Title: x.Title})
	}
	body = strings.TrimSpace(strings.TrimSuffix(strings.TrimPrefix(strings.TrimSpace(body), "```json"), "```"))
	if r.question == toolCheckQuestion && r.verified == 0 {
		h.problem = r.missingTool()
		return
	}
	if r.question == toolCheckQuestion && r.verified > 0 {
		report.Findings = []Finding{{Kind: "fact", Text: "项目只读工具检查通过 · 已收到工具返回", Refs: []Evidence{evidence[0]}}}
	} else if err := json.Unmarshal([]byte(validateAssistantFindings(body, evidence)), &report); err != nil {
		h.problem = "未取得可核对的只读答复，请检查助手连接、工具支持与模型输出后重试"
		if len(r.reads) > 0 {
			s.saveReadTrace(r)
		}
		return
	}
	if r.verified == 0 && !r.receiptOnly(report) {
		h.problem = r.missingTool()
		if len(r.reads) > 0 {
			s.saveReadTrace(r)
		}
		return
	}
	current := map[string]*subjectEvidence{}
	for _, x := range r.refs {
		if strings.HasPrefix(x.ID, "source/") {
			current[x.ID] = x
			continue
		}
		if y := s.resolveSubject(x, r); y != nil && y.Version == x.Version && x.Phase == y.Phase {
			current[x.ID] = x
		}
	}
	gaps := map[string][]string{}
	entry := AssistantActivity{ID: r.id, VerifiedReads: r.verified, Level: "quiet", Sources: r.sources, Reads: r.reads, Kind: "review", Question: reportExcerpt(r.question), Model: r.config.Model, Usage: usage}
	for _, f := range report.Findings {
		valid := true
		for _, ref := range f.Refs {
			if current[ref.SessionID] == nil {
				valid = false
			}
		}
		if !valid {
			continue
		}
		f.Text = reportExcerpt(f.Text)
		if f.Text == "" {
			continue
		}
		r.verifyAttribution(&f)
		if f.Kind == "next" && entry.Level == "quiet" {
			entry.Level = "advice"
		}
		entry.Findings = append(entry.Findings, f)
		if f.Kind == "gap" && len(f.Refs) == 1 {
			key := f.Refs[0].SessionID
			if x := current[key]; (r.question != "" || r.reviewed[key]) && !x.Followed && x.Phase == "已回复" && x.result != "" {
				if !slices.Contains(gaps[key], f.Text) {
					gaps[key] = append(gaps[key], f.Text)
				}
				entry.Level = "action"
			}
		}
	}
	if r.question != "" {
		entry.Kind = "answer"
		entry.Level = "answer"
	} else if entry.Level == "quiet" {
		entry.ID = "quiet/" + r.id
	}
	if len(entry.Findings) == 0 {
		h.problem = "材料已更新或引用不完整，请重新核对"
		return
	}
	tx, e := s.db.Begin()
	if e != nil {
		h.problem = "无法保存助手结果"
		return
	}
	defer tx.Rollback()
	for key, x := range current {
		if x.Followed || x.result == "" || x.Phase != "已回复" {
			continue
		}
		if !r.reviewed[key] && len(gaps[key]) == 0 {
			continue
		}
		_, e = tx.Exec(`INSERT INTO assistant_reviews(project,session,evidence,suggestion) VALUES(?,?,?,?)
   ON CONFLICT(project,session) DO UPDATE SET suggestion=excluded.suggestion,evidence=excluded.evidence,later=CASE WHEN evidence=excluded.evidence THEN later ELSE 0 END`, r.project, key, x.Version, strings.Join(gaps[key], "　•　"))
		if e != nil {
			break
		}
	}
	if e == nil {
		for key := range r.reviewed {
			if x := current[key]; x != nil {
				e = settleReview(tx, r.project, pendingReview{key, x.execution, r.config.Revision})
				if e != nil {
					break
				}
			}
		}
	}
	if e == nil && (len(entry.Findings) > 0 || len(entry.Reads) > 0) {
		e = logHelper(tx, r.project, entry)
	}
	if e != nil || tx.Commit() != nil {
		h.problem = "无法保存助手结果"
		return
	}
}

type FollowUp struct {
	Project, Session, Version string
	Revision                  int64
	Later                     bool
}

func (s *Service) confirmFollow(f FollowUp) (*session, error) {
	a := s.sessions[f.Session]
	cfg := s.helperConfig(f.Project)
	if s.closed || s.broken || !cfg.Enabled || cfg.Revision != f.Revision || s.projectRemoved(f.Project) {
		return nil, assistantStale
	}
	x := s.subject(a, f.Project)
	if x == nil || x.Version != f.Version || x.Suggestion == "" || x.Followed || !f.Later && !x.CanSend {
		return nil, assistantStale
	}
	return a, nil
}
func (s *Service) ActOnFollowUp(f FollowUp) (string, error) {
	s.mu.Lock()
	id := "pa-" + digest(encode([]string{f.Project, f.Session, f.Version}))
	if !s.closed && !s.broken && !f.Later {
		var prior string
		if s.db.QueryRow("SELECT session FROM assistant_actions WHERE command=? AND project=?", id, f.Project).Scan(&prior) == nil {
			s.mu.Unlock()
			return prior, nil
		}
	}
	a, e := s.confirmFollow(f)
	if e != nil {
		s.mu.Unlock()
		return "", e
	}
	if f.Later {
		tx, err := s.db.Begin()
		if err == nil {
			_, err = tx.Exec("UPDATE assistant_reviews SET later=1 WHERE project=? AND session=? AND evidence=?", f.Project, f.Session, f.Version)
			if err == nil {
				err = logHelper(tx, f.Project, AssistantActivity{Session: f.Session, Kind: "later", Text: "已暂缓这条建议，可在助手活动中继续处理"})
			}
			if err == nil {
				err = tx.Commit()
			} else {
				tx.Rollback()
			}
		}
		e = err
		s.helperChanged(f.Project)
		s.mu.Unlock()
		return "", e
	}
	cmd := Command{ID: id, Session: a.ID, ProjectID: a.ProjectID, Directory: a.Directory, Agent: a.Installation.Agent, Program: a.Program, Action: "send", ObservedSeq: a.seq, follow: &f, Text: "请核对上一轮用户明确要求的验证步骤。仅补充原任务范围内尚缺的验证并回传证据。已完成时只说明结果。不要修改代码、提交、推送或变更业务状态。范围不清时请先询问我。"}
	cold := a.State == "offline" || a.Installation.Agent == "zcode" && a.Namespace != "" && zDesktopLayout(a.Program)
	s.mu.Unlock()
	if cold {
		result := s.ResumeAndSend(cmd)
		if result.Problem != "" {
			return "", errors.New(result.Problem)
		}
		return result.ID, nil
	}
	return s.Dispatch(cmd)
}
func (s *Service) recordFollow(tx *sql.Tx, a *session, c *Command) error {
	f := c.follow
	if _, e := tx.Exec("INSERT INTO assistant_actions(command,project,session,evidence,execution) VALUES(?,?,?,?,?)", c.ID, f.Project, a.ID, f.Version, a.ExecutionID); e != nil {
		return e
	}
	for i := len(a.Items) - 1; i >= 0; i-- {
		if a.Items[i].ID == c.ID {
			a.Items[i].AssistantOrigin = c.ID
			a.dirty[i] = true
			break
		}
	}
	return logHelper(tx, f.Project, AssistantActivity{ID: c.ID, Session: a.ID, Kind: "confirmed", Text: "经你确认，已向原会话追加验证请求", Model: a.Model})
}
