package live

import (
	"context"
	"strings"
	"time"
)

// firstTurns is ordered by arrival, guarded by Service.mu. The prepared message
// is durable, but only this process owns permission to start it automatically.
type initialTurn struct {
	defaults     map[string]string
	session      *session
	text, itemID string
}

func (s *Service) waitForModel(a *session, c Command, it Item, text string) (string, error) {
	a.ExecutionID = it.ExecutionID
	it.State = "prepared"
	a.put(it)
	a.Notice = "正在排队，等待空闲模型"
	if _, exists := s.sessions[a.ID]; !exists {
		s.sessions[a.ID] = a
		s.order = append([]string{a.ID}, s.order...)
	}
	if err := s.commit(a, &c); err != nil {
		return "", err
	}
	s.firstTurns = append(s.firstTurns, initialTurn{session: a, text: text, itemID: it.ID, defaults: c.defaults})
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
			err = a.checkIsolation()
		}
		if err == nil && !a.validRefs(a.Items[a.index[entry.itemID]].References) {
			err = refsChanged
		}
		if err == nil {
			err = s.allocate(a, "auto", a.Installation, false)
		}
		if err != nil {
			a.disconnect(err.Error() + "，消息未发送")
			if s.commit(a, nil) != nil {
				return
			}
			continue
		}
		if a.State == "waiting_model" {
			retained = append(retained, entry)
			continue
		}
		a.Notice = ""
		it := a.Items[a.index[entry.itemID]]
		it.applyDefault(a.Model, entry.defaults)
		a.put(it)
		if !external(a.Installation.Agent) {
			if a.PreviousModel != nil {
				if a.link == nil {
					a.disconnect("原连接已关闭，未重发消息")
					if s.commit(a, nil) != nil {
						return
					}
					continue
				}
				call := a.start(it)
				if s.commit(a, nil) != nil {
					return
				}
				a.post(call)
				continue
			}
			a.State = "connecting"
			a.transition(a.ExecutionID, "connecting")
			if s.commit(a, nil) != nil {
				return
			}
			s.connectFirst(a)
			continue
		}
		if a.PreviousModel == nil && (a.Installation.Agent == "opencode" || a.Installation.Agent == "opencode-acp") {
			a.Provider = strings.Split(a.Model, "/")[0]
		}
		a.Turn = uid()
		a.State = "running"

		files := it.Files
		it.State, it.Turn, it.Files = "complete", a.Turn, fileLabels(files)
		a.put(it)
		a.transition(a.ExecutionID, "running")
		if s.commit(a, nil) != nil {
			return
		}
		s.sendExternal(a, entry.text, files, nil)
	}
	s.firstTurns = retained
}

func (s *Service) connectFirst(a *session) {
	ctx, cancel := context.WithCancel(context.Background())
	l := &link{probes: make(chan *readQuery), ready: make(chan struct{}), stopped: make(chan struct{}), cancel: cancel, out: make(chan action, 8)}
	if a.Namespace != "" {
		l.recovery = &threadRecovery{seen: map[string]bool{}}
	}
	a.link = l
	s.wg.Add(1)
	dir := a.Directory
	if a.WorkerAccess != "" || a.Isolated || a.MaterialAnalysis {
		dir = a.writeDir()
	}
	go s.run(ctx, a, l, a.Program, dir)
}

func (s *Service) sendExternal(a *session, text string, files []Attachment, attempt *resumeAttempt) {
	if a.PreviousModel != nil && a.Model != a.PreviousModel.Model {
		a.usage = nil
	}
	if channelFor(a.Installation.Agent).sessions.speak != nil {
		s.startNative(a, text, files, attempt)
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	a.checkCancel = cancel
	s.wg.Add(1)
	auto := a.accessChoice == "auto" && allowsAccess(a.Installation, "auto") && !a.Planner && a.TaskID == "" && a.BatchID == "" && a.WorkerAccess == ""
	go s.runOpen(ctx, cancel, a, text, attempt, auto, a.declaredEffort(a.turnPreference()))
}
