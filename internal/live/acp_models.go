package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"time"
)

// Only decode model values as strings. Other config options can contain
// toggles, numeric values or grouped choices.
type acpSession struct {
	Modes struct {
		CurrentModeID  string
		AvailableModes []struct{ ID string }
	}
	SessionID     string
	ConfigOptions []struct {
		ID, Category string
		CurrentValue json.RawMessage
		Options      json.RawMessage
	}
	Models struct {
		CurrentModelID  string
		AvailableModels []struct{ ModelID string }
	}
}

func (s acpSession) model() (id, current string, options json.RawMessage) {
	for _, opt := range s.ConfigOptions {
		if opt.ID == "model" || opt.Category == "model" && opt.ID != "" {
			_ = json.Unmarshal(opt.CurrentValue, &current)
			if current == "" {
				current = s.Models.CurrentModelID
			}
			return opt.ID, current, opt.Options
		}
	}
	return "", s.Models.CurrentModelID, nil
}

func (s acpSession) canSwitchModel() bool {
	id, current, _ := s.model()
	return current != "" && (id != "" || s.Models.CurrentModelID != "")
}

func (s *acpSession) selectModel(c *acpClient, thread, want string) error {
	id, current, _ := s.model()
	if current == want {
		return nil
	}
	if id == "" && s.Models.CurrentModelID != "" {
		return c.call("session/set_model", object{"sessionId": thread, "modelId": want}, nil)
	}
	if id == "" {
		id = "model"
	}
	var answer acpSession
	if err := c.call("session/set_config_option", object{"sessionId": thread, "configId": id, "value": want}, &answer); err != nil {
		return err
	}
	if _, selected, _ := answer.model(); selected != want || answer.SessionID != "" && answer.SessionID != thread {
		return errors.New("请核对 ACP 中可用的模型名称")
	}
	*s = answer
	return nil
}

func acpOptionValues(raw json.RawMessage) []string {
	var choices []struct {
		Value   string
		Options []struct{ Value string }
	}
	if json.Unmarshal(raw, &choices) != nil {
		return nil
	}
	var values []string
	for _, opt := range choices {
		if opt.Value != "" {
			values = append(values, opt.Value)
		}
		for _, m := range opt.Options {
			values = append(values, m.Value)
		}
	}
	return values
}

func (s acpSession) collectModels(i *agent.Installation) {
	_, current, options := s.model()
	add := func(m string) {
		if modelID.MatchString(m) && !slices.Contains(i.Models, m) {
			i.Models = append(i.Models, m)
		}
	}
	if modelID.MatchString(current) {
		i.DefaultModel = current
		setLevels(i, current, s.effort().levels)
		add(current)
	}
	for _, v := range acpOptionValues(options) {
		add(v)
	}
	if len(i.Models) < 2 {
		for _, m := range s.Models.AvailableModels {
			add(m.ModelID)
		}
	}
	if len(i.Models) > 0 {
		i.ModelSource = "ACP 模型选项"
	}
}
func (s acpSession) detectModels(ctx context.Context, dir string, i *agent.Installation) {
	s.collectModels(i)
	if len(i.Models) >= 2 {
		return
	}
	// A CLI catalog supplements a sparse ACP response. It cannot establish
	// authentication, choose an arbitrary default or enable a conversation.
	probe, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()
	cmd := agentCommand(probe, i.Path, "models")
	cmd.Dir = dir
	prepare(cmd)
	cmd.WaitDelay = time.Second
	data, err := cmd.Output()
	if err != nil || len(data) > 65536 {
		if i.DefaultModel == "" {
			i.ModelIssue = "无法读取模型列表，请重试"
		}
		return
	}
	n := len(i.Models)
	for _, line := range strings.Split(string(data), "\n") {
		fields := strings.Fields(line)
		if len(fields) > 0 && strings.ContainsAny(fields[0], "-/") {
			if modelID.MatchString(fields[0]) && !slices.Contains(i.Models, fields[0]) {
				i.Models = append(i.Models, fields[0])
			}
		}
	}
	if len(i.Models) > n {
		i.ModelSource = "agy models"
		if n > 0 {
			i.ModelSource = "ACP + agy models"
		}
	}
}
