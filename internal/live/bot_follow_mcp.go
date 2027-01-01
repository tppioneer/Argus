package live

import (
	"encoding/json"
	"strings"
)

func (m *coordinator) interactionTools() {
	str := object{"type": "string"}
	rev := object{"type": "integer"}
	m.tools["continue_task"] = tool("continue_task", "Associate the current user message with one existing execution. Classify the exact user feedback. Use kind=material for evidence only (no new run), explain for same-goal questions, review for a different goal or permission. A question about a previous commit is explain. Use the exact IDs from the selected task or get_task_status. Never use for new work.", object{"kind": object{"type": "string", "enum": []string{"material", "explain", "review"}}, "batchId": str, "revision": rev, "taskId": str, "executionId": str, "sessionId": str, "messageRef": str}, "batchId", "revision", "taskId", "executionId", "sessionId", "messageRef")
	m.tools["request_approval"] = tool("request_approval", "Ask for an existing decision or request human review. Never approve. Business questions apply to one waiting task. Actions use the native review panel.", object{"batchId": str, "revision": rev, "taskId": str, "kind": object{"type": "string", "enum": []string{"business", "plan", "file", "command", "delivery"}}, "question": str, "options": object{"type": "array", "items": str}}, "batchId", "revision", "kind")
}
func (m *coordinator) interact(name string, raw json.RawMessage) (object, error) {
	var q struct {
		BatchID, TaskID, ExecutionID, SessionID, MessageRef, Kind, Question string
		Revision                                                            int
		Options                                                             []string
	}
	if json.Unmarshal(raw, &q) != nil || m.handled != "" || m.created != "" && q.BatchID != m.created {
		return nil, stale
	}
	s := m.host
	s.mu.Lock()
	if s.closed || s.broken {
		s.mu.Unlock()
		return nil, unavailable
	}
	b, e := batchFrom(s.db, q.BatchID)
	if e != nil || b.BotID != m.bot || b.ProjectID != m.project || b.Revision != q.Revision {
		s.mu.Unlock()
		return nil, stale
	}
	var t *Task
	for i := range b.Tasks {
		if b.Tasks[i].ID == q.TaskID {
			t = &b.Tasks[i]
			break
		}
	}
	if name == "continue_task" {
		s.mu.Unlock()
		if t == nil || t.SessionID == "" || t.ExecutionID == "" || t.ExecutionID != q.ExecutionID || t.SessionID != q.SessionID || q.MessageRef != m.input.ID || len(m.input.Files) > 0 {
			return nil, stale
		}
		c := FollowRequest{uid(), m.conversation, b.ID, t.ID, t.ExecutionID, t.SessionID, m.input.Text, b.Revision}
		if q.Kind == "review" || q.Kind != "" && q.Kind != "material" && q.Kind != "explain" {
			return m.review(b, "超出原任务范围，请核对新的修改或交付要求。")
		}
		state, e := s.followBotTask(c, m.input.ID, q.Kind)
		if e != nil {
			return nil, e
		}
		m.handled = name
		return object{"status": state, "taskId": t.ID, "messageId": c.ID}, nil
	}
	defer s.mu.Unlock()
	if q.Kind == "business" {
		if t == nil || b.Authorization == "" {
			return nil, stale
		}
		if t.Rule == nil && t.State == "ready" && b.State == "approved" && strings.TrimSpace(q.Question) != "" && len(q.Question) <= 1000 && len(q.Options) <= 10 {
			t.Question = q.Question
			t.Options = q.Options
			b.requestRule(t)
			if e = s.saveBatch(&b); e != nil {
				return nil, e
			}
		}
		s.signalBot()
		if t.Rule == nil || t.Rule.State != "pending" {
			return nil, stale
		}
		m.handled = name
		return object{"requestId": t.Rule.ID, "status": "needsApproval", "revision": b.Revision}, nil
	}
	label := map[string]string{"plan": "分工与权限", "file": "文件范围", "command": "测试命令", "delivery": "分支交付"}[q.Kind]
	if label == "" {
		return nil, stale
	}
	return m.reviewLocked(b, "请在任务卡核对"+label+"。本次请求没有授予执行权限。")
}
func (m *coordinator) review(b Batch, body string) (object, error) {
	m.host.mu.Lock()
	defer m.host.mu.Unlock()
	return m.reviewLocked(b, body)
}
func (m *coordinator) reviewLocked(b Batch, body string) (object, error) {
	if m.host.closed || m.host.broken {
		return nil, unavailable
	}
	id := uid()
	if _, e := m.host.db.Exec("INSERT INTO bot_messages(id,conversation,kind,body,ref) VALUES(?,?,'review',?,?)", id, m.conversation, body, b.ID); e != nil {
		return nil, e
	}
	m.handled = "review"
	return object{"requestId": id, "status": "needsReview", "batchId": b.ID}, nil
}
