package live

import (
	"argus.local/desktop/internal/agent"
	"errors"
	"slices"
	"strings"
)

type zModel struct {
	ProviderID, ModelID string
	Options             struct{ ReasoningLevel string }
}

func (m zModel) id() string {
	id := m.ProviderID + "/" + m.ModelID
	if m.ProviderID == "" || m.ModelID == "" || strings.Contains(m.ProviderID, "/") || !modelID.MatchString(id) {
		return ""
	}
	return id
}

type zOption struct {
	Ref           zModel
	ContextWindow int64
	Reasoning     struct {
		Levels       []struct{ Value string }
		DefaultLevel string
	}
	Properties struct{ InputFormat struct{ SupportsText *bool } }
}

func (o zOption) levels() []string {
	var out []string
	for _, level := range o.Reasoning.Levels {
		out = append(out, level.Value)
	}
	return out
}

func (o zOption) selection(preference string) (object, bool) {
	if text := o.Properties.InputFormat.SupportsText; text != nil && !*text {
		return nil, false
	}
	if o.Ref.id() == "" {
		return nil, false
	}
	model := object{"providerId": o.Ref.ProviderID, "modelId": o.Ref.ModelID}
	level := o.Reasoning.DefaultLevel
	if preference != "" && slices.Contains(o.levels(), preference) {
		level = preference
	}
	if level == "" && len(o.Reasoning.Levels) > 0 {
		level = o.Reasoning.Levels[0].Value
	}
	if level != "" {
		if len(o.Reasoning.Levels) > 0 && !slices.ContainsFunc(o.Reasoning.Levels, func(x struct{ Value string }) bool { return x.Value == level }) {
			return nil, false
		}
		model["options"] = object{"reasoningLevel": level}
	}
	return model, true
}

func (s *zSnapshot) catalog() agent.Installation {
	current := s.Settings.Model.Current.id()
	i := agent.Installation{DefaultModel: current, ModelSource: "ZCode · 会话模型", SessionModels: true}
	for _, opt := range s.Settings.Model.Available {
		id := opt.Ref.id()
		if _, ok := opt.selection(""); ok && !slices.Contains(i.Models, id) {
			i.Models = append(i.Models, id)
			setLevels(&i, id, opt.levels())
			setWindow(&i, id, opt.ContextWindow)
		}
	}
	i.Features.ModelSwitch = current != "" && len(i.Models) > 0
	if current != "" && !slices.Contains(i.Models, current) {
		i.Models = append(i.Models, current)
	}
	return i
}

func (p *zPeer) switchModel(snap zSnapshot, want string) (zSnapshot, error) {
	for _, opt := range snap.Settings.Model.Available {
		if opt.Ref.id() != want {
			continue
		}
		model, ok := opt.selection(p.effort)
		if !ok {
			break
		}
		var updated zSnapshot
		err := p.call("session/setModel", object{
			"sessionId": snap.Session.SessionID, "model": model,
			"expectedRevision": snap.Runtime.StateRevision, "persistAsWorkspaceLastUsed": false,
		}, &updated)
		if errors.Is(err, errZCredential) {
			return snap, err
		}
		if err != nil || updated.Settings.Model.Current.id() != want || p.effort != "" && updated.Settings.Model.Current.Options.ReasoningLevel != p.effort {
			return snap, errors.New("ZCode 未确认目标模型，请检查模型与推理档位。消息未发送")
		}
		return updated, nil
	}
	return snap, errors.New("ZCode 原会话未提供所选模型，请重新选择。消息未发送")
}
