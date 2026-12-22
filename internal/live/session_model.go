package live

import (
	"errors"
	"slices"
)

// ModelChoice is the next explicit user turn's preference. Model remains the
// actual model used for resume, queued work and history until dispatch.
func (s *Service) SetSessionModel(id, choice string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	a := s.sessions[id]
	if s.closed || s.broken || a == nil || a.Thread == "" || a.archiving || a.Archived || a.Planner || a.TaskID != "" ||
		a.Imported && a.Namespace == "" || a.Detached || a.NativeState == "deleted" || a.NativeState == "archived" ||
		a.shipping() || a.unconfirmed() || a.PendingNative || a.checking || a.waiting() || a.ExecutionID != "" ||
		len(a.Queue) > 0 || a.State != "ready" && a.State != "offline" {
		return errors.New("仅可为可续聊的空闲会话切换模型")
	}
	if !a.canSelectModel() {
		return errors.New("当前执行者不支持原线程切换模型")
	}
	p, err := s.pool()
	if err != nil {
		return err
	}
	pref, err := s.preferences()
	if err != nil {
		return err
	}
	enabled, rotation := candidates(a.Installation, pref, p.Models)
	if pref.Products[productID(a.Installation.Agent)].Disconnected || choice == "auto" && len(rotation) == 0 || choice != "auto" && !slices.Contains(enabled, choice) {
		return errors.New("当前模型不可用，请核对 Agent 和模型目录")
	}
	a.ModelChoice = choice
	return s.commit(a, nil)
}

func (a *session) canSelectModel() bool {
	switch a.Installation.Agent {
	case "codex", "agy", "opencode", "opencode-acp":
		return true
	}
	return false
}

type priorModel struct {
	Model, Provider string
	Automatic       bool
}

// Use the same allocator as a new conversation without replacing its thread.
func (s *Service) routeContinuation(a *session) error {
	request := a.ModelChoice
	if request == "" && a.Automatic && a.TaskID == "" && a.canSelectModel() {
		request = "auto"
	}
	if request == "" {
		return nil
	}
	prev := priorModel{a.Model, a.Provider, a.Automatic}
	if err := s.allocate(a, request, a.Installation, false); err != nil {
		a.ModelChoice = ""
		return err
	}
	a.PreviousModel = &prev
	a.Automatic = request == "auto"
	return nil
}

func (a *session) finishSelection(state string) {
	prev := a.PreviousModel
	if prev == nil {
		return
	}
	switch state {
	case "completed", "stopped", "interrupted":
		a.PreviousModel = nil
	case "failed", "disconnected":
		a.Model, a.Provider, a.Automatic = prev.Model, prev.Provider, prev.Automatic
		a.ModelChoice = ""
		a.PreviousModel = nil
	}
}
