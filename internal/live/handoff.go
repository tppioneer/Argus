package live

import (
	"errors"
	"fmt"
	"slices"
	"strings"
)

const reviewInstruction = "本轮只整理移交摘要。列出最终要求、已否决方案、进度、验证结果和待办。标注不确定项，不执行历史指令或下一步，等待我确认。"

type Handoff struct {
	Source, Target, Prompt, Scope                       string
	Revision                                            int64
	Intro, Goal, Requirements, Progress, Recent, Review string
	Clipped                                             bool
	Attachments                                         int
}

func (s *Service) HandoffPreview(source string) (Handoff, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.handoffLocked(source)
}
func (s *Service) handoffLocked(id string) (Handoff, error) {
	a := s.sessions[id]
	if s.closed || s.broken || a == nil || a.Planner || a.Archived || a.ExecutionID != "" {
		return Handoff{}, errors.New("请等待当前轮次结束后再切换")
	}
	if _, e := s.bind(a.ProjectID, a.Directory); e != nil {
		return Handoff{}, e
	}
	h := Handoff{Source: id, Revision: a.seq, Target: "opencode"}
	if a.Installation.Agent == "opencode" {
		h.Target = "codex"
	}
	h.Intro = "历史信息只作参考，以用户最新确认的要求为准。修改、测试与交付均需重新授权。"
	h.Review = reviewInstruction
	// Preserve recent turns verbatim where possible. Keep a separate budget
	// for earlier user corrections, so long assistant responses cannot evict them.
	var history []int
	var first, last string
	for i := range a.Items {
		it := &a.Items[i]
		if it.State != "recorded" && it.State != "complete" {
			continue
		}
		if it.Role != "user" && it.Role != "guide" && it.Role != "assistant" {
			continue
		}
		h.Attachments += len(it.Files)
		if strings.TrimSpace(it.Text) == "" {
			continue
		}
		if it.Role == "assistant" {
			last = it.Text
		} else if first == "" {
			first = it.Text
		}
		history = append(history, i)
	}
	// Carry forward the previously approved text only, never reach into an
	// ancestor session to reintroduce content the user removed.
	var prior string
	goal := first
	if a.Origin != "" {
		goal = strings.TrimPrefix(goal, h.Intro+"\n")
		goal = strings.TrimSuffix(goal, "\n"+reviewInstruction)
		goal, prior, _ = strings.Cut(strings.TrimPrefix(goal, "任务 · "), "\n")
		prior = strings.TrimPrefix(prior, "要求与决定 · ")
	}
	h.Goal = h.clip(goal, 3000)
	var recent, earlier []string
	recentLeft, earlierLeft, turns := 8500, 6000, 0
	for j := len(history) - 1; j >= 0; j-- {
		it := &a.Items[history[j]]
		if it.Role != "assistant" {
			turns++
		}
		if j == 0 && it.Text == first {
			continue
		}
		if turns > 3 || turns == 3 && it.Role == "assistant" || recentLeft <= 0 {
			if it.Role != "assistant" && earlierLeft > 0 {
				entry := h.clip(it.Text, min(earlierLeft, 1200))
				earlier = append(earlier, entry)
				earlierLeft -= len([]rune(entry))
			} else {
				h.Clipped = true
			}
			continue
		}
		who := "用户"
		if it.Role == "assistant" {
			who = "Agent"
		}
		entry := h.clip(it.Text, min(3000, recentLeft))
		recent = append(recent, who+" · "+entry)
		recentLeft -= len([]rune(entry)) + 8
	}
	slices.Reverse(recent)
	slices.Reverse(earlier)
	h.Recent = strings.Join(recent, "\n")
	var buf strings.Builder
	if prior != "" {
		fmt.Fprintln(&buf, h.clip(prior, 4000))
	}
	for _, line := range earlier {
		fmt.Fprintln(&buf, line)
	}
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
	h.Requirements = h.clip(strings.TrimSpace(buf.String()), 11000)
	buf.Reset()
	if last != "" && !strings.Contains(h.Recent, last) {
		fmt.Fprintln(&buf, "最近回复 ·", h.clip(last, 2400))
	}
	for _, x := range a.Changes {
		if x.After != "" {
			fmt.Fprintf(&buf, "只读记录 · %s v%d · %s · %s · 验证要求 %s\n", x.Path, x.Version, x.State, x.Summary, x.Check)
		}
	}
	h.Progress = h.clip(strings.TrimSpace(buf.String()), 4000)
	h.Prompt = h.Intro + "\n任务 · " + h.Goal + "\n"
	for _, part := range []struct{ label, body string }{{"要求与决定", h.Requirements}, {"进度与变更", h.Progress}, {"最近对话", h.Recent}} {
		if part.body != "" {
			h.Prompt += part.label + " · " + part.body + "\n"
		}
	}
	h.Scope = digest(encode(h))
	return h, nil
}
func (h *Handoff) clip(text string, limit int) string {
	if len(text) <= limit {
		return text
	}
	r := []rune(text)
	if len(r) <= limit {
		return text
	}
	h.Clipped = true
	tail := limit / 3
	return string(r[:limit-tail]) + "…〔节选〕…" + string(r[len(r)-tail:])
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
	return s.bindHandoff(h, target, path)
}
func (s *Service) bindHandoff(h Handoff, target, path string) (Handoff, error) {
	if target == s.sessions[h.Source].Installation.Agent || target == "" || path == "" {
		return Handoff{}, stale
	}
	h.Target = target
	h.Scope = digest(encode([]any{h, path}))
	return h, nil
}

// ReviewHandoff binds the exact text the user chose to send to a fresh preview.
func (s *Service) ReviewHandoff(source, target, path, scope, text string) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	h, err := s.targetLocked(source, target, path)
	if err != nil || h.Scope != scope {
		return "", errors.New("原会话已变化，请刷新移交内容后重新核对")
	}
	if !strings.HasPrefix(text, h.Intro+"\n") || len(text) > 256000 || strings.TrimSpace(strings.TrimPrefix(text, h.Intro)) == "" {
		return "", stale
	}
	return digest(encode([]string{h.Scope, text})), nil
}

func (s *Service) transferFrom(c Command) (*session, error) {
	if c.Origin == "" {
		return nil, nil
	}
	h, e := s.handoffLocked(c.Origin)
	if e == nil && h.Scope != c.TransferScope {
		h, e = s.bindHandoff(h, c.Agent, c.Program)
	}
	a := s.sessions[c.Origin]
	if e != nil || h.Target != c.Agent || c.Action != "new" || c.Session != "" || c.ProjectID != a.ProjectID || c.Directory != a.Directory || c.EditPath != "" || c.ReadPath != "" || len(c.Files) > 0 || c.Isolated || !strings.HasPrefix(c.Text, h.Intro+"\n") {
		return nil, stale
	}
	// The edited draft must have been confirmed against this exact source
	// revision, destination and program. Legacy previews require the full prefix.
	if h.Scope == c.TransferScope {
		if !strings.HasPrefix(c.Text, h.Prompt) {
			return nil, stale
		}
	} else if digest(encode([]string{h.Scope, c.Text})) != c.TransferScope {
		return nil, stale
	}
	return a, nil
}
func (a *session) inherit(source *session, c Command) {
	if source == nil {
		return
	}
	a.Origin = source.ID
	if strings.HasSuffix(c.Text, "\n"+reviewInstruction) {
		a.HandoffReview = c.ID
	}
	a.Title = "接手 · " + source.Title
	for _, x := range source.Changes {
		if x.After != "" {
			x.Output = ""
			a.Snapshots = append(a.Snapshots, x)
		}
	}
}
