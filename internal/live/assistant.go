package live

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"
)

type projectHelper struct {
	reviewAt    time.Time
	reviewTimer *time.Timer
	reviewing   bool
	overlaps    []WorkspaceOverlap
	library     projectLibrary
	completed   map[string]string
	config      AssistantConfig
	run         *assistantRun
	timer       *time.Timer
	problem     string
	pending     bool
}
type AssistantBadge struct {
	Revision              int64
	Busy, Unread, Overlap bool
	Notices               map[string]string `json:",omitempty"`
}
type AssistantSubject struct {
	ID, Title, Agent, Model, Status, Phase, Summary, Request, Version, Suggestion, Goal string
	Later, Followed, CanSend                                                            bool
	Activity                                                                            int64
}
type AssistantActivity struct {
	Level                                    string          `json:",omitempty"`
	VerifiedReads                            int             `json:",omitempty"`
	Reads                                    []string        `json:",omitempty"`
	Sources                                  []ProjectSource `json:",omitempty"`
	ID, Kind, Session, Text, Question, Model string
	At                                       int64
	Findings                                 []Finding
	Usage                                    *ContextUsage
}
type AssistantView struct {
	Pending  int
	Overlaps []WorkspaceOverlap
	Config   AssistantConfig
	Sessions []AssistantSubject
	Activity []AssistantActivity
	Busy     bool
	Problem  string
	Cursor   int64
}
type subjectEvidence struct {
	AssistantSubject
	execution, goal, answer, result string
}

func eligible(a *session, id string) bool {
	return a != nil && a.ProjectID == id && !a.Planner && a.Discussion == "" && a.TaskID == "" && a.BatchID == "" && !a.InstallAdvice && !a.Archived && !a.Removed && !a.SourceArchived && !a.LocalArchived && !a.Detached && a.NativeState != "archived" && a.NativeState != "deleted"
}

// The dashboard can display local facts without ever invoking an adapter.
// A native index or replay has no local execution binding.
func (s *Service) subject(a *session, project string) *subjectEvidence {
	if !eligible(a, project) {
		return nil
	}
	var root Item
	for i := len(a.Items) - 1; i >= 0; i-- {
		it := a.Items[i]
		if it.Role == "user" && it.ExecutionID != "" && it.State != "unsent" && it.State != "queued" {
			root = it
			break
		}
	}
	if root.ID == "" {
		return nil
	}
	var execution string
	if s.db.QueryRow("SELECT execution_id FROM executions WHERE execution_id=? AND session_id=? AND project_id=? AND state<>'removed' AND (state<>'queued' OR execution_id=?)", root.ExecutionID, a.ID, project, a.ExecutionID).Scan(&execution) != nil {
		return nil
	}
	c := a.boardCard("", project, "", 0, true)
	x := &subjectEvidence{AssistantSubject: AssistantSubject{ID: a.ID, Title: a.Title, Phase: c.Phase, Status: c.Group, Summary: c.Summary, Request: c.Request, Agent: a.Installation.Agent, Model: a.Model, Activity: a.Activity}, goal: reportExcerpt(root.Text), execution: execution}
	x.Goal = brief(x.goal)
	// Codex can keep streaming while a question awaits the user. Preserve
	// the original pending request even when the workbench shows "running".
	if x.Request == "" && a.ExecutionID != "" {
		for i := len(a.Decisions) - 1; i >= 0; i-- {
			d := a.Decisions[i]
			if d.State != "pending" || d.ExecutionID != a.ExecutionID {
				continue
			}
			x.Request, x.Status, x.Phase = d.ID, "wait", "待回复"
			if len(d.Questions) > 0 {
				x.Summary = brief(d.Questions[0].Question)
			}
			break
		}
	}
	if d := a.decision(x.Request); x.Status == "wait" && (d == nil || d.Permission || d.Kind != "question" || len(d.Questions) == 0 || d.Questions[0].IsSecret) {
		x.Summary = x.Phase + "，请回原会话处理"
	}
	for i := len(a.Items) - 1; i >= 0; i-- {
		it := a.Items[i]
		if it.ExecutionID == execution && it.Role == "assistant" && it.State == "complete" {
			x.answer = reportExcerpt(it.Text)
			break
		}
		if it.ID == root.ID {
			break
		}
	}
	var raw []byte
	if s.db.QueryRow("SELECT data FROM execution_results WHERE execution_id=?", execution).Scan(&raw) == nil {
		var r ExecutionResult
		if json.Unmarshal(raw, &r) == nil && r.SessionID == a.ID && r.ExecutionID == execution && r.ProjectID == project {
			x.result = r.ResultID
			if c.Group == "done" {
				x.Status = "other"
				x.Phase = "已回复"
			}
			if result := a.assistantCheck(r); result != "" && a.ExecutionID == "" {
				x.Summary = result
				x.Status = "done"
				x.Phase = "验证通过"
			}
			if r.Check == "failed" && a.ExecutionID == "" {
				x.Phase = "验证未通过"
			}
		}
	}
	x.Version = digest(encode([]string{a.ID, a.ProjectID, a.Directory, a.Workspace, a.TreeKey, a.Program, a.Installation.Agent, a.Version, a.Namespace, a.Thread, a.Model, a.ModelChoice, string(encode(a.Access)), root.ID, execution, x.result, x.goal, x.answer}))
	var sent string
	x.Followed = root.AssistantOrigin != "" || s.db.QueryRow("SELECT command FROM assistant_actions WHERE execution=?", execution).Scan(&sent) == nil
	if x.Followed && x.Phase == "已回复" {
		x.Phase = "待核实"
		x.Summary = "Agent 报告 · " + x.Summary
	}
	if s.db.QueryRow("SELECT suggestion,later FROM assistant_reviews WHERE project=? AND session=? AND evidence=?", project, a.ID, x.Version).Scan(&x.Suggestion, &x.Later) == nil && x.Suggestion != "" && !x.Followed {
		x.CanSend = x.Phase == "已回复" && a.ModelChoice == "" && x.result != "" && a.ExecutionID == "" && a.Thread != "" && (a.State == "ready" || a.State == "offline" && a.Installation.Features.Resume) && !a.waiting() && !a.archiving && !a.Paused && !a.PendingNative && !a.unconfirmed() && len(a.Queue) == 0 && a.NativeState != "missing" && a.NativeState != "unavailable"
	}
	return x
}
func (s *Service) subjects(id string) []*subjectEvidence {
	out := []*subjectEvidence{}
	for _, a := range s.sessions {
		if x := s.subject(a, id); x != nil {
			out = append(out, x)
		}
	}
	slices.SortFunc(out, func(a, b *subjectEvidence) int {
		if a.Activity > b.Activity {
			return -1
		}
		if a.Activity < b.Activity {
			return 1
		}
		return strings.Compare(a.ID, b.ID)
	})
	return out
}
func logHelper(tx *sql.Tx, id string, entry AssistantActivity) error {
	entry.At = time.Now().UnixMilli()
	if entry.ID == "" {
		entry.ID = uid()
	}
	_, e := tx.Exec("INSERT OR IGNORE INTO assistant_activity(project,id,data) VALUES(?,?,?)", id, entry.ID, string(encode(entry)))
	return e
}
func (s *Service) helperChanged(id string) {
	if s.notifyHelper != nil {
		s.notifyHelper(id)
	}
}
func OnProjectAssistantChanged(s *Service, emit func(string)) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken || s.notifyHelper != nil {
		return
	}
	hints := make(chan string, 32)
	s.notifyHelper = func(id string) {
		select {
		case hints <- id:
		default:
		}
	}
	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		for id := range hints {
			if id == "" {
				return
			}
			emit(id)
		}
	}()
	s.closeHelper = func() { close(hints) }
}
func (s *Service) AssistantBadges() map[string]AssistantBadge {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := map[string]AssistantBadge{}
	if s.closed || s.broken {
		return out
	}
	for id, h := range s.helpers {
		if !h.config.Enabled {
			continue
		}
		var seq, read int64
		s.db.QueryRow("SELECT COALESCE(MAX(seq),0) FROM assistant_activity WHERE project=? AND id NOT LIKE 'overlap/%' AND id NOT LIKE 'quiet/%' AND id NOT LIKE 'pending/%'", id).Scan(&seq)
		s.db.QueryRow("SELECT ack_seq FROM consumer_offsets WHERE consumer_id=?", "pa-read/"+id).Scan(&read)
		badge := AssistantBadge{Revision: h.config.Revision, Busy: h.run != nil, Unread: seq > read}
		if h.config.Mode == "assist" && hasNotice(h) {
			badge.Overlap = true
			badge.Notices = map[string]string{}
			for _, x := range h.overlaps {
				if x.State == "new" {
					for _, side := range x.Sides {
						interval := fmt.Sprint(x.Start)
						if x.End != x.Start {
							interval += fmt.Sprint("–", x.End)
						}
						badge.Notices[side.Session] = x.Symbol + " · 第 " + interval + " 行"
					}
				}
			}
		}
		out[id] = badge
	}
	return out
}
func (s *Service) MarkAssistantRead(id string, cursor int64) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken || !s.helperConfig(id).Enabled {
		return stale
	}
	r, e := s.db.Exec("INSERT INTO consumer_offsets SELECT ?,seq FROM assistant_activity WHERE project=? AND seq=? ON CONFLICT(consumer_id) DO UPDATE SET ack_seq=excluded.ack_seq WHERE ack_seq<excluded.ack_seq", "pa-read/"+id, id, cursor)
	if e == nil {
		if n, _ := r.RowsAffected(); n > 0 {
			s.helperChanged(id)
		}
	}
	return e
}
func (s *Service) ReadProjectAssistant(id string) (AssistantView, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	v := AssistantView{Sessions: []AssistantSubject{}, Activity: []AssistantActivity{}}
	if s.closed || s.broken || s.projectRemoved(id) {
		return v, stale
	}
	if !s.helperConfig(id).Enabled {
		return v, nil
	}
	h := s.helpers[id]
	v.Config = h.config
	v.Overlaps = h.overlaps
	v.Busy = h.run != nil
	v.Problem = h.problem
	valid := map[string]bool{}
	subjects := s.subjects(id)
	if !v.Busy && h.timer == nil && len(h.completed) == 0 {
		waiting, err := s.pendingReviews(id, h.config, subjects)
		if err != nil {
			return v, err
		}
		v.Pending = len(waiting)
	}
	for _, x := range subjects {
		v.Sessions = append(v.Sessions, x.AssistantSubject)
		valid[x.ID] = true
	}
	if h.config.IncludeSynced {
		for _, a := range s.sessions {
			if canReadSynced(a, id, h.config) {
				valid[syncedPrefix+a.ID] = true
			}
		}
	}
	rows, e := s.db.Query("SELECT seq,data FROM assistant_activity WHERE project=? AND id NOT LIKE 'overlap/%' AND id NOT LIKE 'pending/%' AND (id LIKE 'pin/%' OR seq IN (SELECT seq FROM assistant_activity WHERE project=? AND id NOT LIKE 'pending/%' ORDER BY seq DESC LIMIT 100)) ORDER BY seq DESC", id, id)
	if e != nil {
		return v, e
	}
	defer rows.Close()
	for rows.Next() {
		var b []byte
		var a AssistantActivity
		var seq int64
		if rows.Scan(&seq, &b) != nil || json.Unmarshal(b, &a) != nil {
			return v, unavailable
		}
		v.Cursor = max(v.Cursor, seq)
		if a.Session != "" && !valid[a.Session] {
			continue
		}
		if !h.config.contextEnabled() {
			a.Sources = nil
		}
		a.Sources = slices.DeleteFunc(a.Sources, func(src ProjectSource) bool { return src.Session != "" && !valid[src.Session] })
		a.Findings = slices.DeleteFunc(a.Findings, func(f Finding) bool {
			for _, r := range f.Refs {
				if !valid[r.SessionID] && !(h.config.contextEnabled() && strings.HasPrefix(r.SessionID, "source/")) {
					return true
				}
			}
			return false
		})
		v.Activity = append(v.Activity, a)
	}
	return v, rows.Err()
}

// Consume only committed receipts. A startup high-water mark keeps closed
// periods and restarts from triggering model requests.
func (s *Service) drainAssistant() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.assistantTimer = nil
	if s.closed || s.broken {
		return
	}
	if s.consumeAssistant(true) != nil {
		// The next committed event will resume from the last durable offset.
		return
	}
}
func (s *Service) consumeAssistant(wake bool) error {
	touched := map[string]bool{}
	completed := map[string]map[string]string{}
	for {
		n := 0
		e := consumeReceipts(s.db, "project-assistant-v1", 256, func(tx *sql.Tx, r Receipt) error {
			n++
			var id, sid string
			if err := tx.QueryRow("SELECT project_id,session_id FROM executions WHERE execution_id=?", r.ExecutionID).Scan(&id, &sid); err != nil {
				return err
			}
			if !eligible(s.sessions[sid], id) {
				return nil
			}
			if _, ok := touched[id]; !ok && s.helperConfig(id).Enabled {
				touched[id] = false
			}
			if s.helperConfig(id).Enabled && r.Kind == "DecisionResolved" && r.State == "delivered" {
				return logHelper(tx, id, AssistantActivity{ID: r.EventID, Session: sid, Kind: "decision", Text: "原会话已收到你的答复"})
			}
			if r.Kind != "ResultRecorded" {
				return nil
			}
			var command string
			if tx.QueryRow("SELECT command FROM assistant_actions WHERE execution=?", r.ExecutionID).Scan(&command) == nil {
				text := "已收到跟进回复，验证结果待核实"
				if r.State != "completed" {
					text = "跟进结束 · 请核对原会话"
				}
				var data []byte
				var result ExecutionResult
				if tx.QueryRow("SELECT data FROM execution_results WHERE execution_id=?", r.ExecutionID).Scan(&data) == nil && json.Unmarshal(data, &result) == nil {
					if verified := s.sessions[sid].assistantCheck(result); verified != "" {
						text = verified
					}
				}
				return logHelper(tx, id, AssistantActivity{ID: r.EventID, Session: sid, Kind: "result", Text: text})
			}
			if s.helperConfig(id).Enabled && r.State == "completed" {
				touched[id] = true
				if completed[id] == nil {
					completed[id] = map[string]string{}
				}
				completed[id][sid] = r.ExecutionID
				if c := s.helperConfig(id); c.contextEnabled() && c.Mode == "assist" {
					return queueReview(tx, id, pendingReview{sid, r.ExecutionID, c.Revision})
				}
			}
			return nil
		})
		if e != nil {
			return e
		}
		if n < 256 {
			break
		}
	}
	if !wake {
		return nil
	}
	for id, review := range touched {
		h := s.helpers[id]
		s.helperChanged(id)
		s.scheduleOverlap(id, h, time.Second)
		if review && h.config.contextEnabled() && h.config.Mode == "assist" {
			if h.completed == nil {
				h.completed = map[string]string{}
			}
			for sid, exec := range completed[id] {
				h.completed[sid] = exec
			}
			s.scheduleHelper(id, h)
		}
	}
	return nil
}

func (s *Service) afterAssistantCommit(a *session, c *Command) {
	if !s.loaded || a.Planner || a.TaskID != "" || len(s.helpers) == 0 {
		return
	}
	id := a.ProjectID
	if c != nil && a.Isolated {
		s.scheduleOverlap(id, s.helpers[id], time.Second)
	}
	if s.helperConfig(id).Enabled && (c != nil || a.Archived || a.Detached || a.Removed || a.SourceArchived || a.LocalArchived) {
		s.helperChanged(id)
	}
	if s.assistantTimer == nil && (len(a.states) > 0 || len(a.Decisions) > 0) {
		s.assistantTimer = time.AfterFunc(200*time.Millisecond, s.drainAssistant)
	}
}

var assistantStale = errors.New("会话已更新，请重新核对项目建议")
