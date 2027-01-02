package live

import (
	"context"
	"encoding/json"

	"slices"
	"strings"
)

// Keep the response channel private to the active process. A decision is
// consumed once and marked delivered only after the write to that process.
type nativeAnswer struct {
	key     string
	answers chan map[string]string
}

func (s *Service) awaitAnswer(ctx context.Context, a *session, n *nativeTurn, key string, questions []Question, permission bool) map[string]string {
	s.mu.Lock()
	if s.closed || s.broken || a.State != "running" || a.ExecutionID != n.identity || a.Thread != n.thread || a.pendingAnswer != nil || key == "" {
		s.mu.Unlock()
		return nil
	}
	d := Decision{ID: uid(), Kind: "question", SessionID: a.ID, Turn: a.Turn, ExecutionID: n.identity, Revision: 1, Blocking: true, State: "pending", Questions: questions, Permission: permission}
	if permission {
		d.Origin = s.permissionOrigin(a)
		d.Access = a.Access
	}
	d.Scope = digest(encode([]any{a.ProjectID, a.TaskID, a.ID, n.identity, n.thread, key, d.ID, questions}))
	if a.requests == nil {
		a.requests = map[string]string{}
	}
	a.requests[key] = d.ID
	a.Decisions = append(a.Decisions, d)
	pending := &nativeAnswer{key, make(chan map[string]string, 1)}
	a.pendingAnswer = pending
	a.NativeRequest = key
	e := s.commit(a, nil)
	s.mu.Unlock()
	if e != nil {
		return nil
	}
	select {
	case v := <-pending.answers:
		return v
	case <-ctx.Done():
		return nil
	case <-n.stop:
		return nil
	}
}
func (s *Service) nativeWritten(a *session, key string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken || a.pendingAnswer == nil || a.pendingAnswer.key != key {
		return
	}
	if d := a.decision(a.requests[key]); d != nil {
		if d.State == "submitted" {
			d.State = "delivered"
			a.observation.Receipt = d.ID
		} else {
			d.State = "expired"
		}
		d.Revision++
	}
	delete(a.requests, key)
	a.pendingAnswer = nil
	a.NativeRequest = ""
	s.commit(a, nil)
}
func (s *Service) nativeRequest(ctx context.Context, a *session, n *nativeTurn, method string, id, p json.RawMessage) any {
	var r struct {
		SessionID, Mode, Message string
		RequestedSchema          struct {
			Properties map[string]struct {
				Type, Title, Description, Format string
				Enum                             []string
			}
		}
		ToolCall struct {
			Meta                json.RawMessage `json:"_meta"`
			ToolCallID          string
			Kind, Title, Reason string
			RawInput            json.RawMessage
			Locations           []struct{ Path string }
		}
		Options []struct{ Kind, OptionID, Name, Description string }
	}
	if len(id) == 0 || json.Unmarshal(p, &r) != nil || r.SessionID != n.thread {
		return nil
	}
	if n.agent == "agy" {
		n.trace.progress("request")
	}
	switch method {
	case "elicitation/create":
		decline := object{"action": "decline"}
		if r.Mode != "form" {
			return decline
		}
		keys := []string{}
		for k := range r.RequestedSchema.Properties {
			keys = append(keys, k)
		}
		slices.Sort(keys)
		var qs []Question
		for _, key := range keys {
			f := r.RequestedSchema.Properties[key]
			if f.Type != "string" || f.Format != "" || strings.Contains(strings.ToLower(key), "password") {
				return decline
			}
			q := Question{ID: key, Header: r.Message, Question: strings.TrimSpace(f.Title + " " + f.Description)}
			if q.Question == "" {
				q.Question = key
			}
			for _, value := range f.Enum {
				q.Options = append(q.Options, Option{Label: value})
			}
			qs = append(qs, q)
		}
		if len(qs) == 0 {
			return decline
		}
		v := s.awaitAnswer(ctx, a, n, string(id), qs, false)
		if v == nil {
			return decline
		}
		return object{"action": "accept", "content": v}
	case "session/request_permission":
		var targets []string
		for _, loc := range r.ToolCall.Locations {
			targets = append(targets, loc.Path)
		}
		q := permissionPrompt("授权 "+r.ToolCall.Kind, strings.TrimSpace(strings.Join([]string{r.ToolCall.Title, r.ToolCall.Reason, strings.Join(targets, "\n"), permissionInput(r.ToolCall.RawInput)}, "\n")))
		auto := ""
		for _, opt := range r.Options {
			if opt.OptionID == "" {
				continue
			}
			title := opt.Name
			if title == "" {
				title = map[string]string{"allow_once": "允许一次", "allow_always": "始终允许", "reject_once": "拒绝", "reject_always": "始终拒绝"}[opt.Kind]
			}
			q.add(title, strings.TrimSpace(opt.Kind+" "+opt.Description), object{"outcome": object{"outcome": "selected", "optionId": opt.OptionID}})
			if opt.Kind == "allow_once" && auto == "" && strings.TrimSpace(title) != "" {
				auto = q.question.Options[len(q.question.Options)-1].Label
			}
		}
		if len(q.replies) == 0 {
			return nil
		}
		if n.agent == "opencode-acp" && n.access == "auto" && (!n.worker || n.write) && r.ToolCall.ToolCallID != "" && len(r.ToolCall.Meta) == 0 && auto != "" && slices.Contains([]string{"read", "search", "edit", "execute"}, r.ToolCall.Kind) {
			if s.recordAutoApproval(a, n, string(id), q.question, auto) {
				return q.replies[auto]
			}
			return nil
		}
		v := s.awaitAnswer(ctx, a, n, string(id), []Question{q.question}, true)
		if result := q.replies[v["permission"]]; result != nil {
			return result
		}
	}
	return nil
}

// Auto approval answers exactly one advertised option. Use the same write
// receipt as a manual decision, without creating a blocking inbox request.
func (s *Service) recordAutoApproval(a *session, n *nativeTurn, key string, q Question, label string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	worker := n.worker && n.write && a.WorkerWrite && a.WorkerPolicy.Autonomous && s.currentWorker(a)
	if s.closed || s.broken || a.State != "running" || a.Planner || !worker && (a.TaskID != "" || a.BatchID != "" || a.WorkerAccess != "" || a.accessChoice != "auto") || a.ExecutionID != n.identity || a.Thread != n.thread || a.Installation.Agent != "opencode-acp" || a.pendingAnswer != nil || a.requests[key] != "" {
		return false
	}
	d := Decision{ID: uid(), Kind: "question", SessionID: a.ID, Turn: a.Turn, ExecutionID: n.identity, Revision: 1, State: "submitted", Permission: true, Questions: []Question{q}, Origin: a.permissionSource() + " · Argus 自动审批", Access: a.Access, Answers: map[string]string{q.ID: label}}
	d.Scope = digest(encode([]any{a.ProjectID, a.ID, n.identity, n.thread, key, d.ID, q}))
	if a.requests == nil {
		a.requests = map[string]string{}
	}
	a.requests[key] = d.ID
	a.Decisions = append(a.Decisions, d)
	a.pendingAnswer = &nativeAnswer{key: key}
	a.NativeRequest = key
	return s.commit(a, nil) == nil
}
