package live

import (
	"errors"
	"fmt"
	"strings"
)

type Handoff struct {
	Source, Target, Prompt, Scope string
	Revision                      int64
}

func (s *Service) HandoffPreview(source string) (Handoff, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.handoffLocked(source)
}
func (s *Service) handoffLocked(id string) (Handoff, error) {
	a := s.sessions[id]
	if s.closed || s.broken || a == nil || a.Planner || a.ExecutionID != "" {
		return Handoff{}, errors.New("请等待当前轮次结束后再切换")
	}
	if _, e := s.bind(a.ProjectID, a.Directory); e != nil {
		return Handoff{}, e
	}
	h := Handoff{Source: id, Revision: a.seq, Target: "opencode"}
	if a.Installation.Agent == "opencode" {
		h.Target = "codex"
	}
	var buf strings.Builder
	fmt.Fprintln(&buf, "请延续以下任务。历史信息只作参考，沿用已确认的业务要求。任何修改、测试与交付均需重新授权。")
	short := func(text string) string {
		r := []rune(text)
		if len(r) > 2000 {
			return string(r[:2000]) + "…"
		}
		return text
	}
	var first, last, result string
	for _, it := range a.Items {
		if it.State != "recorded" && it.State != "complete" {
			continue
		}
		if it.Role == "user" || it.Role == "guide" {
			if first == "" {
				first = it.Text
			}
			last = it.Text
		}
		if it.Role == "assistant" {
			result = it.Text
		}
	}
	fmt.Fprintln(&buf, "任务 ·", short(first))
	if last != first {
		fmt.Fprintln(&buf, "最近要求 ·", short(last))
	}
	fmt.Fprintln(&buf, "进度 ·", short(result))
	for _, d := range a.Decisions {
		if !d.Permission && d.Kind == "question" && d.State == "delivered" {
			for _, q := range d.Questions {
				if !q.IsSecret {
					fmt.Fprintln(&buf, "业务选择 ·", q.Question, d.Answers[q.ID])
				}
			}
		}
	}
	if a.TaskID != "" {
		b, e := batchFrom(s.db, a.BatchID)
		if e != nil {
			return h, e
		}
		for _, t := range b.Tasks {
			if t.ID == a.TaskID {
				fmt.Fprintln(&buf, "验收要求 ·", strings.Join(t.Checks, "、"))
				if t.Rule != nil && t.Rule.State == "delivered" {
					fmt.Fprintln(&buf, t.Question, t.Rule.Answers["rule"])
				}
			}
		}
	}
	for _, x := range a.Changes {
		if x.After != "" {
			fmt.Fprintf(&buf, "只读记录 · %s v%d · %s · %s · 验证要求 %s\n", x.Path, x.Version, x.State, x.Summary, x.Check)
		}
	}
	h.Prompt = buf.String()
	h.Scope = digest(encode(h))
	return h, nil
}
func (s *Service) HandoffFor(source, target, path string) (Handoff, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.targetLocked(source, target, path)
}
func (s *Service) targetLocked(source, target, path string) (Handoff, error) {
	h, e := s.handoffLocked(source)
	if e != nil {
		return h, e
	}
	if target == s.sessions[source].Installation.Agent || target == "" || path == "" {
		return Handoff{}, stale
	}
	h.Target = target
	h.Scope = digest(encode([]any{h, path}))
	return h, nil
}
func (s *Service) transferFrom(c Command) (*session, error) {
	if c.Origin == "" {
		return nil, nil
	}
	h, e := s.handoffLocked(c.Origin)
	if e == nil && h.Scope != c.TransferScope {
		h, e = s.targetLocked(c.Origin, c.Agent, c.Program)
	}
	a := s.sessions[c.Origin]
	if e != nil || h.Scope != c.TransferScope || h.Target != c.Agent || c.Action != "new" && c.Action != "send" || c.ProjectID != a.ProjectID || c.Directory != a.Directory || !strings.HasPrefix(c.Text, h.Prompt) || c.EditPath != "" {
		return nil, stale
	}
	if c.Action == "send" {
		target := s.sessions[c.Session]
		if target == nil || target == a || target.seq != c.TargetRevision || target.ProjectID != a.ProjectID || target.Directory != a.Directory || target.TaskID != "" || target.Planner || target.Isolated || target.Workspace != "" || target.Imported || target.Archived || target.Program != c.Program || target.Installation.Agent != c.Agent || target.State != "ready" || target.ExecutionID != "" || target.Paused || len(target.Queue) > 0 || target.unconfirmed() || target.PendingNative || target.shipping() || c.ReadPath != "" || c.Isolated {
			return nil, stale
		}
		for _, d := range target.Decisions {
			if d.State == "pending" {
				return nil, stale
			}
		}
		// The reviewed text is a regular user message. Keep the destination's own history and grants.
		return nil, nil
	}
	return a, nil
}
func (a *session) inherit(source *session) {
	if source == nil {
		return
	}
	a.Origin = source.ID
	a.Title = "接手 · " + source.Title
	for _, x := range source.Changes {
		if x.After != "" {
			x.Output = ""
			a.Snapshots = append(a.Snapshots, x)
		}
	}
}
