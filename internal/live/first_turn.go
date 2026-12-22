package live

import (
	"context"
	"strings"
	"time"
)

// firstTurns is ordered by arrival, guarded by Service.mu. The prepared message
// is durable, but only this process owns permission to start it automatically.
type initialTurn struct {
	session *session
	text    string
}

func (s *Service) waitForModel(a *session, c Command, it Item, text string) (string, error) {
	a.ExecutionID = it.ExecutionID
	it.State = "prepared"
	a.put(it)
	a.Notice = "正在排队，等待空闲模型"
	s.sessions[a.ID] = a
	s.order = append([]string{a.ID}, s.order...)
	if err := s.commit(a, &c); err != nil {
		return "", err
	}
	s.firstTurns = append(s.firstTurns, initialTurn{a, text})
	return a.ID, nil
}

// Run after a committed release or catalog change. The next allocation sees
// the previous reservation even before that Agent finishes connecting.
func (s *Service) releaseFirstTurns() {
	if s.closed || s.broken || len(s.firstTurns) == 0 {
		return
	}
	waiting := s.firstTurns
	s.firstTurns = nil
	var retained []initialTurn
	for _, entry := range waiting {
		a := entry.session
		if a.State != "waiting_model" {
			continue
		}
		_, err := s.bind(a.ProjectID, a.Directory)
		if err == nil {
			err = s.allocate(a, "auto", a.Installation, false)
		}
		if err != nil {
			a.disconnect(err.Error() + "，首条消息未发送")
			if s.commit(a, nil) != nil {
				return
			}
			continue
		}
		if a.Model == "" {
			retained = append(retained, entry)
			continue
		}
		a.Notice = ""
		if !external(a.Installation.Agent) {
			a.State = "connecting"
			a.transition(a.ExecutionID, "connecting")
			if s.commit(a, nil) != nil {
				return
			}
			s.connectFirst(a)
			continue
		}
		if a.Installation.Agent == "opencode" || a.Installation.Agent == "opencode-acp" {
			a.Provider = strings.Split(a.Model, "/")[0]
		}
		a.Turn = uid()
		a.State = "running"
		it := a.Items[0]
		files := it.Files
		it.State, it.Turn, it.Files = "complete", a.Turn, fileLabels(files)
		a.put(it)
		a.transition(a.ExecutionID, "running")
		if s.commit(a, nil) != nil {
			return
		}
		s.sendExternal(a, entry.text, files)
	}
	s.firstTurns = retained
}

func (s *Service) connectFirst(a *session) {
	ctx, cancel := context.WithCancel(context.Background())
	l := &link{stopped: make(chan struct{}), cancel: cancel, out: make(chan action, 8)}
	a.link = l
	s.wg.Add(1)
	go s.run(ctx, a, l, a.Program, a.Directory)
}

func (s *Service) sendExternal(a *session, text string, files []Attachment) {
	if a.Installation.Agent != "opencode" {
		s.startNative(a, text, files)
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	a.checkCancel = cancel
	s.wg.Add(1)
	go s.runOpen(ctx, cancel, a, text)
}
