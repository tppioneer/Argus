package live

import (
	"errors"
	"strings"
)

type FollowRequest struct {
	ID, ConversationID, BatchID, TaskID, ExecutionID, SessionID, Text string
	Revision                                                          int
}
type FollowNote struct{ ID, Source, ExecutionID, SessionID, State string }

func proposesWork(text string) bool {
	return includes(strings.ToLower(text), "重构", "重写", "改写", "修改代码", "写入", "提交", "推送", "执行命令", "创建分支", "部署", "另开", "新任务", "git ", "commit", "push", "rewrite", "refactor", "deploy")
}

// User text in a worker cannot elevate that assignment. Redirect proposals
// to its owning conversation without starting another turn or allocating tools.
func (s *Service) reviewWorker(a *session, c Command) error {
	b, e := batchFrom(s.db, a.BatchID)
	if e != nil || b.ProjectID != a.ProjectID {
		return stale
	}
	for _, t := range b.Tasks {
		if t.ID != a.TaskID || a.ID != t.SessionID {
			continue
		}
		if t.Attempt == "" || a.Program != t.Program || a.Installation.Agent != t.Agent {
			return stale
		}
		outside := false
		for _, id := range issueNumber.FindAllString(c.Text, -1) {
			if !b.references(t, id) {
				outside = true
			}
		}
		if !outside {
			return nil
		}
		var topic string
		if s.db.QueryRow("SELECT conversation FROM bot_links WHERE batch=?", b.ID).Scan(&topic) != nil {
			return stale
		}
		if len(c.Text) > 64000 {
			return stale
		}
		_, e = s.db.Exec(`INSERT OR IGNORE INTO bot_messages(id,conversation,kind,body,ref) VALUES(?,?,'proposal',?,?)`, c.ID, topic, "来自「"+t.Title+"」的请求超出本次任务范围，未交给执行者。\n"+c.Text, b.ID)
		if e != nil {
			return e
		}
		return errors.New("超出当前任务范围，已转交我的 Bot，未执行。可回到主对话另拟方案")
	}
	return stale
}

func (s *Service) FollowBotTask(c FollowRequest) (string, error) {
	return s.followBotTask(c, "", "explain")
}
func (s *Service) followBotTask(c FollowRequest, source, kind string) (string, error) {
	s.mu.Lock()
	if s.closed || s.broken {
		s.mu.Unlock()
		return "", unavailable
	}
	b, e := batchFrom(s.db, c.BatchID)
	var topic string
	if e != nil || b.Revision != c.Revision || b.Authorization == "" || len(c.ID) < 8 || len(c.ID) > 100 || s.db.QueryRow("SELECT id FROM bot_conversations WHERE removed=0 AND id=? AND bot=?", c.ConversationID, b.BotID).Scan(&topic) != nil {
		s.mu.Unlock()
		return "", stale
	}
	p, e := s.botProject(b.ProjectID)
	if e != nil || s.ownSources(p, []string{c.Text}) != nil || strings.TrimSpace(c.Text) == "" || len(c.Text) > 32000 {
		s.mu.Unlock()
		return "", stale
	}
	var cmd Command
	queued := false
	for i := range b.Tasks {
		t := &b.Tasks[i]
		if t.ID != c.TaskID || t.SessionID != c.SessionID || t.ExecutionID != c.ExecutionID {
			continue
		}
		a := s.sessions[t.SessionID]
		if a == nil || a.TaskID != t.ID || a.BatchID != b.ID || a.Program != t.Program || t.Attempt == "" {
			continue
		}
		for _, num := range issueNumber.FindAllString(c.Text, -1) {
			if !b.references(*t, num) {
				s.mu.Unlock()
				return "", errors.New("请核对原单号，尚未投递")
			}
		}
		if len(b.Sources) >= 100 {
			s.mu.Unlock()
			return "", stale
		}
		b.Sources = append(b.Sources, c.Text)
		t.Sources = append(t.Sources, len(b.Sources))
		if kind != "material" {
			t.Checks = append(t.Checks, "同范围补充 · "+c.Text)
		} else {
			t.Checks = append(t.Checks, "原任务参考材料 · 保持验收范围")
		}
		t.Follows = append(t.Follows, FollowNote{c.ID, topic, t.ExecutionID, t.SessionID, "linked"})
		cmd = Command{ID: c.ID, Text: c.Text, Session: a.ID, Directory: a.Directory, ProjectID: a.ProjectID, Agent: t.Agent, Program: a.Program, Turn: a.Turn}
		if kind == "material" {
			t.Follows[len(t.Follows)-1].State = "material"
			break
		}
		if t.State == "running" && !a.WorkerWrite && a.State == "running" && a.ExecutionID == t.ExecutionID && a.Installation.Features.Steer {
			cmd.Action = "steer"
		}
		if canExplain(*t) && a.State == "ready" && a.ExecutionID == "" {
			cmd.Action = "send"
		} else if cmd.Action == "" && t.State == "running" {
			queued = true
		}
		break
	}
	if cmd.ID == "" {
		s.mu.Unlock()
		return "", stale
	}
	tx, e := s.db.Begin()
	if e == nil {
		defer tx.Rollback()
		if e = b.save(tx); e == nil {
			if e = recordFollow(tx, b, c, queued); e != nil {
				tx.Rollback()
				s.mu.Unlock()
				return "", e
			}
			if source == "" {
				e = addMessage(tx, c.ID, topic, "user", c.Text, b.ID)
			} else {
				res, err := tx.Exec("UPDATE bot_messages SET ref=? WHERE id=? AND conversation=? AND kind='user' AND body=? AND ref=''", b.ID, source, topic, c.Text)
				if err != nil {
					e = err
				} else if n, _ := res.RowsAffected(); n != 1 {
					e = stale
				}
			}
		}
		if e == nil {
			label := "已关联原任务 · 未扩大授权"
			if queued {
				label = "已排队 · 原执行完成后继续只读追问"
			}
			e = addMessage(tx, uid(), topic, "follow", label, b.ID)
		}
		if e == nil {
			e = tx.Commit()
		}
	}
	s.mu.Unlock()
	if e != nil {
		return "", e
	}
	if queued {
		return "queued", nil
	}
	if cmd.Action != "" {
		cmd.expectedTask = c.TaskID
		cmd.expectedRevision = b.Revision
		if _, e = s.Dispatch(cmd); e == nil {
			return "pendingDelivery", nil
		}
	}
	return "linked", nil
}

func canExplain(t Task) bool {
	return !t.reviewing() && (t.State == "analyzed" || t.State == reviewState || t.State == "verified" || t.State == "scoped") && (t.Ticket == nil || t.Ticket.State != "stopped" && t.Ticket.State != "cancelled")
}

const explainScope = "\n本轮仅作只读追问。核对原任务的目标和证据，解释已有结果。若涉及新目标、写入或重新交付，列明原因和需要主控决定的动作，禁止自行执行。"

func (s *Service) linkAfterReply(a *session, id, correction, review string) (*Batch, error) {
	b, e := batchFrom(s.db, a.BatchID)
	if e != nil {
		return nil, e
	}
	for i := range b.Tasks {
		t := &b.Tasks[i]
		if t.ID != a.TaskID || a.ID != t.SessionID {
			continue
		}
		if t.Ticket != nil {
			var n int
			if s.db.QueryRow("SELECT count(*) FROM bot_effects WHERE ticket=? AND state='sending'", t.Ticket.ID).Scan(&n) != nil || n != 0 {
				return nil, stale
			}
		}
		if !canExplain(*t) || b.State == "paused" {
			return nil, stale
		}
		if review != "" {
			if !t.maySupplement() || t.Outcome.Key != review || !t.supplementScope(a) || !b.permits(*t) || !s.claimValid(b) || t.Attempt != b.attempt(*t) || b.Authorization == "" || b.State != "done" && b.State != "running" {
				return nil, stale
			}
			t.Supplement = t.goalKey()
			t.Follows = append(t.Follows, FollowNote{id, review, t.ExecutionID, t.SessionID, "review"})
		}
		if t.ResultID != "" {
			t.Results = append(t.Results, t.ResultID)
		}
		t.Readback = id
		if review != "" && t.Mode != "read" {
			t.Readback = ""
		}
		t.Continuation = correction
		if correction != "" {
			if !validContinuation(s.db, correction, b, *t) {
				return nil, stale
			}
			t.Readback = ""
		}
		t.ExecutionID = id
		t.State = "running"
		t.ResultID = ""
		b.State = "running"
		return &b, nil
	}
	return nil, stale
}
