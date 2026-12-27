package live

import "time"

func canWarm(a *session) bool {
	return a != nil && a.Imported && !a.Archived && !a.archiving && !a.Detached && !a.Planner && a.TaskID == "" &&
		a.Namespace != "" && a.Installation.Agent == "codex" && a.Installation.Features.Resume &&
		a.Thread != "" && (a.NativeState == "" || a.NativeState == "available") && a.State == "offline" &&
		!a.checking && !a.PendingNative && !a.unconfirmed() && !a.waiting() && !a.shipping() &&
		a.ExecutionID == "" && len(a.Queue) == 0 && a.link == nil
}

// Only the existing binding can be prepared. There is no text, file or
// turn authority on this endpoint, and no retry queue survives this call.
func (s *Service) PrepareConversation(id string, seq int64) error {
	s.mu.Lock()
	a := s.sessions[id]
	if s.closed || s.broken || seq <= 0 || !canWarm(a) || a.seq != seq {
		s.mu.Unlock()
		return stale
	}
	cmd := Command{ID: uid(), Session: id, ProjectID: a.ProjectID, Directory: a.Directory, Program: a.Program, Agent: "codex", Action: "resume", warmSeq: seq}
	s.mu.Unlock()
	_, err := s.dispatch(cmd, nil)
	return err
}

// Reset only after durable changes. The lease is tied to this exact link
// and revision. Never interrupt a turn, queue, approval or native check.
func (s *Service) trackIdle(a *session) {
	l := a.link
	if l == nil || l.recovery == nil {
		return
	}
	if l.added {
		l.addedAt = a.seq
		l.added = false
	}
	if l.idle != nil {
		l.idle.Stop()
		l.idle = nil
	}
	if a.State != "ready" || a.ExecutionID != "" || a.PendingNative || len(a.Queue) != 0 || a.waiting() || a.unconfirmed() || a.shipping() {
		return
	}
	seq := a.seq
	l.idle = time.AfterFunc(10*time.Minute, func() {
		s.mu.Lock()
		defer s.mu.Unlock()
		if s.closed || s.broken || a.link != l || a.seq != seq || a.State != "ready" {
			return
		}
		if a.checking || a.archiving {
			s.trackIdle(a)
			return
		}
		a.disconnect("连接已关闭，历史已保留")
		_ = s.commit(a, nil)
	})
}
