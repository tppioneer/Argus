package live

import (
	"argus.local/desktop/internal/agent"
	"encoding/json"
	"errors"
	"slices"
	"time"
)

var errEffortReceipt = errors.New("当前模型未确认推理档位，消息未发送")

type acpEffort struct {
	id, current string
	levels      []string
}

func (s acpSession) effort() acpEffort {
	for _, opt := range s.ConfigOptions {
		if opt.ID == "" || opt.Category != "thought_level" && opt.ID != "effort" && opt.ID != "reasoning_effort" && opt.ID != "thought_level" {
			continue
		}
		var current string
		if json.Unmarshal(opt.CurrentValue, &current) != nil {
			continue
		}
		return acpEffort{opt.ID, current, acpOptionValues(opt.Options)}
	}
	return acpEffort{}
}

// Set the model first. Variant availability and the wire option ID belong to
// the active session, not to the CLI version or a previous provider.
func (s *acpSession) selectEffort(c *acpClient, thread, want string) error {
	opt := s.effort()
	if want == "" || want == opt.current || !slices.Contains(opt.levels, want) {
		return nil
	}
	var answer acpSession
	err := c.call("session/set_config_option", object{"sessionId": thread, "configId": opt.id, "value": want}, &answer)
	got := answer.effort()
	_, before, _ := s.model()
	_, after, _ := answer.model()
	if err != nil || answer.SessionID != "" && answer.SessionID != thread || got.id != opt.id || got.current != want || before != "" && after != before {
		return errEffortReceipt
	}
	s.ConfigOptions = answer.ConfigOptions
	return nil
}

// Probe only the empty session created for discovery, never a linked user
// thread. No prompt is sent. Keep the original discovery order and default.
func probeACPEfforts(c *acpClient, data acpSession, i *agent.Installation, wire map[string]dshOption) {
	id, initial, raw := data.model()
	thread := data.SessionID
	setLevels(i, i.DefaultModel, data.effort().levels)
	if id == "" || initial == "" || thread == "" {
		return
	}
	offered := acpOptionValues(raw)
	deadline := time.Now().Add(2 * time.Second)
	changed := false
	for _, model := range i.Models {
		if model == i.DefaultModel {
			continue
		}
		if time.Now().After(deadline) {
			break
		}
		target := model
		if wire != nil {
			target = wire[model].value
		}
		if target == "" || !slices.Contains(offered, target) {
			continue
		}
		changed = true
		if data.selectModel(c, thread, target) != nil {
			break
		}
		setLevels(i, model, data.effort().levels)
	}
	if changed {
		_ = data.selectModel(c, thread, initial)
	}
}
