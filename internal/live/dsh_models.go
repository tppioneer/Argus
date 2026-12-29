package live

import (
	"argus.local/desktop/internal/agent"
	"encoding/json"
	"errors"
	"strings"
)

// ACP encodes the provider and model as a JSON tuple inside a string.
// Keep the advertised wire value intact. Never infer aliases between IDs.
type dshOption struct{ value, provider string }

func dshOptions(data acpSession) (agent.Installation, map[string]dshOption, error) {
	id, current, raw := data.model()
	var info agent.Installation
	choices := map[string]dshOption{}
	add := func(value string) string {
		var pair []string
		if json.Unmarshal([]byte(value), &pair) != nil || len(pair) != 2 || !modelID.MatchString(pair[0]) || strings.Contains(pair[0], "/") || !modelID.MatchString(pair[1]) {
			return ""
		}
		key := pair[1]
		if pair[0] != "deepseek-official" || strings.Contains(key, "/") {
			key = pair[0] + "/" + pair[1]
		}
		if !modelID.MatchString(key) || key == "auto" || key == "default" {
			return ""
		}
		if _, ok := choices[key]; !ok {
			choices[key] = dshOption{value, pair[0]}
			info.Models = append(info.Models, key)
		}
		return key
	}
	info.DefaultModel = add(current)
	if id == "" || info.DefaultModel == "" {
		return info, nil, errors.New("DSH 未返回可核对的当前模型")
	}
	for _, value := range acpOptionValues(raw) {
		add(value)
	}
	info.ModelSource = "DSH ACP · 会话模型"
	info.Features.ModelSwitch = true
	info.SessionModels = true
	setLevels(&info, info.DefaultModel, data.effort().levels)
	return info, choices, nil
}

func (c *acpClient) chooseDSH(data *acpSession, thread, want string) (agent.Installation, string, error) {
	info, choices, err := dshOptions(*data)
	if err != nil {
		return info, "", err
	}
	opt, ok := choices[want]
	if !ok {
		return info, "", errors.New("DSH 原会话已无所选模型，请重新选择，消息未发送")
	}
	if info.DefaultModel != want {
		if err = data.selectModel(c, thread, opt.value); err != nil {
			return info, "", err
		}
		info, _, err = dshOptions(*data)
		if err != nil || info.DefaultModel != want {
			return info, "", errors.New("DSH 未确认目标模型，消息未发送")
		}
	}
	return info, opt.provider, nil
}
