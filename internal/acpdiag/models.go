package acpdiag

import (
	"encoding/json"
	"slices"
)

type options struct {
	Value   string
	Options []struct{ Value string }
}
type session struct {
	SessionID string
	Models    struct {
		CurrentModelID  string
		AvailableModels []struct{ ModelID string }
	}
	ConfigOptions []struct {
		ID, Category          string
		CurrentValue, Options raw
	}
}
type catalog struct {
	current, key string
	ids          []string
	effort       bool
}

func (s session) catalog() catalog {
	m := catalog{current: s.Models.CurrentModelID}
	add := func(id string) {
		if id != "" && !slices.Contains(m.ids, id) {
			m.ids = append(m.ids, id)
		}
	}
	for _, x := range s.Models.AvailableModels {
		add(x.ModelID)
	}
	for _, opt := range s.ConfigOptions {
		switch opt.ID {
		case "reasoning_effort", "effort", "thinking_level", "reasoningEffort", "thought_level":
			m.effort = true
		}
		if opt.Category == "thought_level" || opt.Category == "reasoning_effort" {
			m.effort = true
		}
		if (opt.ID == "model" || opt.Category == "model") && opt.ID != "" {
			m.key = opt.ID
			var v string
			if json.Unmarshal(opt.CurrentValue, &v) == nil && v != "" {
				m.current = v
			}
			var choices []options
			if json.Unmarshal(opt.Options, &choices) == nil {
				for _, x := range choices {
					add(x.Value)
					for _, child := range x.Options {
						add(child.Value)
					}
				}
			}
		}
	}
	add(m.current)
	return m
}
func (m catalog) set(c *client, id, want string) (string, error) {
	if m.key == "" {
		// Legacy ACP acknowledges the request without returning the selected model.
		return "acknowledged", c.call("session/set_model", object{"sessionId": id, "modelId": want}, nil, nil)
	}
	var s session
	err := c.call("session/set_config_option", object{"sessionId": id, "configId": m.key, "value": want}, &s, nil)
	if err != nil {
		return "", err
	}
	if s.SessionID != "" && s.SessionID != id {
		return "", problem("thread_mismatch")
	}
	if s.catalog().current != want {
		return "", problem("not_confirmed")
	}
	return "passed", nil
}
