package live

import (
	"argus.local/desktop/internal/agent"
	"errors"
	"slices"
)

// ModelChoice is the next explicit user turn's preference. Model remains the
// actual model used for resume, queued work and history until dispatch.
func (s *Service) SetSessionModel(id, choice string) error {
	s.mu.Lock()
	a := s.sessions[id]
	// Old snapshots have no capability bit. Consult the pinned installation
	// without holding the service lock or replacing the stored resume identity.
	var refreshed agent.Installation
	if a != nil && a.State == "offline" && !a.Installation.SessionModels && !s.closed && !s.broken {
		program, product := a.Program, a.Installation.Agent
		s.mu.Unlock()
		refreshed, _ = s.InspectAgent(product, program, false)
		s.mu.Lock()
		a = s.sessions[id]
	}
	defer s.mu.Unlock()
	if s.closed || s.broken || a == nil || a.Thread == "" || a.archiving || a.Archived || a.Planner || a.TaskID != "" ||
		a.Imported && a.Namespace == "" || a.Detached || a.NativeState == "deleted" || a.NativeState == "archived" ||
		a.shipping() || a.unconfirmed() || a.PendingNative || a.checking || a.waiting() || a.ExecutionID != "" ||
		len(a.Queue) > 0 || a.State != "ready" && a.State != "offline" {
		return errors.New("仅可为可续聊的空闲会话切换模型")
	}
	info := a.Installation
	if a.State == "offline" && !info.SessionModels && refreshed.Usable() && refreshed.Agent == info.Agent && refreshed.Path == a.Program && refreshed.Version == info.Version {
		info = refreshed
	}
	if !info.Features.ModelSwitch {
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
	enabled, rotation := candidates(info, pref, p.Models)
	if pref.Products[productID(a.Installation.Agent)].Disconnected || choice == "auto" && len(rotation) == 0 || choice != "auto" && !slices.Contains(enabled, choice) {
		return errors.New("当前模型不可用，请核对 Agent 和模型目录")
	}
	a.ModelChoice = choice
	return s.commit(a, nil)
}

func applySessionModels(i *agent.Installation, binding agent.Installation) {
	if !binding.SessionModels {
		return
	}
	i.SessionModels = true
	if i.Agent == "zcode" {
		applyCapabilities(i, binding)
	} else {
		// ACP describes effort for the selected model only.
		setLevels(i, binding.DefaultModel, binding.Reasoning[binding.DefaultModel])
	}
	// Several CLIs put the current model first. Retain the order of
	// surviving options so changing the model cannot move the pool cursor.
	available := make(map[string]bool, len(binding.Models))
	for _, m := range binding.Models {
		available[m] = true
	}
	models := make([]string, 0, len(available))
	for _, list := range [][]string{i.Models, binding.Models} {
		for _, m := range list {
			if available[m] {
				models = append(models, m)
				delete(available, m)
			}
		}
	}
	i.Models, i.DefaultModel, i.ModelSource = models, binding.DefaultModel, binding.ModelSource
	i.Features.ModelSwitch = i.Features.Resume && binding.Features.ModelSwitch
}

type priorModel struct {
	Model, Provider string
	Automatic       bool
}

// Use the same allocator as a new conversation without replacing its thread.
func (s *Service) routeContinuation(a *session) error {
	request := a.ModelChoice
	if request == "" && a.Automatic && a.TaskID == "" && a.Installation.Features.ModelSwitch {
		request = "auto"
	}
	if request == "" {
		return nil
	}
	if !a.Installation.Features.ModelSwitch {
		return errors.New("当前安装未声明原线程切换模型能力，请重新检测")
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
