package live

import (
	"argus.local/desktop/internal/agent"
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"os"
	"slices"
	"strings"
)

// Only this projection crosses Wails. Never return credentials, headers, paths
// or arbitrary provider options. The selection is bound to the displayed route.
type PredictionRoute struct{ ID, Mode, Destination string }
type predictionTarget struct {
	kind, provider, base, env, model string
	installation                     agent.Installation
}

func (s *Service) PredictionRoute(agentID, model string) PredictionRoute {
	_, view := s.predictionTarget(agentID, model)
	return view
}

func (s *Service) predictionTarget(id, model string) (predictionTarget, PredictionRoute) {
	var target predictionTarget
	var view PredictionRoute
	if s.catalog == nil || !validBotModel(model) || (id != "codex" && id != "opencode" && id != "dsh") {
		return target, view
	}
	programs := s.catalog.Preferred(func(key string) bool { return key == id || id == "opencode" && key == "opencode-acp" })
	if len(programs) == 0 {
		return target, view
	}
	info := programs[0]
	target = predictionProvider(info, model)
	if target.kind == "" {
		return target, view
	}
	target.installation = info
	view.Mode = target.kind
	view.Destination = target.provider
	if u, err := url.Parse(target.base); err == nil && u.Host != "" {
		view.Destination += " · " + u.Host
	}
	view.ID = digest(encode([]string{id, model, info.Path, target.kind, target.provider, target.base, target.env, target.model}))
	return target, view
}

func predictionProvider(info agent.Installation, model string) predictionTarget {
	var none predictionTarget
	provider, name, _ := strings.Cut(model, "/")
	if info.Agent == "dsh" {
		patches, err := dshProfiles()
		if err != nil {
			return none
		}
		for _, patch := range patches {
			if patch["id"] != "llm-pi-ai" {
				continue
			}
			routes, _ := patch["config"].(object)["providers"].(map[string]dshRoute)
			r := routes[provider]
			for _, m := range r.Models {
				if r.API == "openai-completions" && m.ID == name {
					return predictionTarget{kind: "api", provider: provider, model: name, base: r.Base, env: r.Key}
				}
			}
		}
		return none
	}
	key := info.Agent
	if key == "opencode" {
		key = "opencode-acp"
	}
	path, e := userConfigPath(key)
	if e != nil {
		return none
	}
	cfg, e := nativeConfig(path)
	if e != nil {
		return none
	}
	if key == "codex" {
		if !info.Features.ComposerPredictions || cfg["profile"] != nil {
			return none
		}
		id, _ := cfg["model_provider"].(string)
		if id == "" {
			id = "openai"
		}
		base, _ := nativeMap(nativeMap(cfg["model_providers"])[id])["base_url"].(string)
		if base == "" && id == "openai" {
			base = os.Getenv("OPENAI_BASE_URL")
		}
		if !toolName.MatchString(id) || base != "" && !validEndpoint(base) {
			return none
		}
		return predictionTarget{kind: "codex", provider: id, model: model, base: base}
	}
	if cfg["plugin"] != nil || !toolName.MatchString(provider) || !validBotModel(name) || os.Getenv("OPENCODE_CONFIG_CONTENT") != "" || os.Getenv("OPENCODE_CONFIG") != "" {
		return none
	}
	item := nativeMap(nativeMap(cfg["provider"])[provider])
	if item == nil && (provider == "opencode" || provider == "opencode-go") && !openV2(info.Version) {
		return predictionTarget{kind: "acp", provider: provider, model: model}
	}
	var base, env, alias string
	if openV2(info.Version) {
		item = nativeMap(nativeMap(cfg["providers"])[provider])
		if item["package"] != "@opencode/ai/providers/openai-compatible" {
			return none
		}
		opt := nativeMap(item["settings"])
		keys := toolStrings(item["env"])
		if len(keys) != 1 || len(opt) != 1 {
			return none
		}
		base, _ = opt["baseURL"].(string)
		env = keys[0]
		alias, _ = nativeMap(nativeMap(item["models"])[name])["modelID"].(string)
	} else {
		if item["npm"] != "@ai-sdk/openai-compatible" {
			return none
		}
		opt := nativeMap(item["options"])
		if len(opt) == 1 && opt["baseURL"] != nil && nativeMap(item["models"])[name] != nil {
			base, _ = opt["baseURL"].(string)
			if !validEndpoint(base) || nativeMap(nativeMap(item["models"])[name])["id"] != nil {
				return none
			}
			return predictionTarget{kind: "acp", provider: provider, base: base, model: model}
		}
		if len(opt) != 2 {
			return none
		}
		base, _ = opt["baseURL"].(string)
		ref, _ := opt["apiKey"].(string)
		if !strings.HasPrefix(ref, "{env:") || !strings.HasSuffix(ref, "}") {
			return none
		}
		env = ref[5 : len(ref)-1]
		alias, _ = nativeMap(nativeMap(item["models"])[name])["id"].(string)
	}
	if nativeMap(item["models"])[name] == nil {
		return none
	}
	if alias != "" {
		name = alias
	}
	if !validBotModel(name) || !validEndpoint(base) || !routeKey.MatchString(env) || os.Getenv(env) == "" {
		return none
	}
	return predictionTarget{kind: "api", provider: provider, model: name, base: base, env: env}
}

func (s *Service) runPrediction(ctx context.Context, p PredictionSettings, source agent.Installation, l *link, prompt string, m *predictionAttempt) string {
	target, view := s.predictionTarget(p.Agent, p.Model)
	if view.ID == "" || p.Route != view.ID || ctx.Err() != nil {
		return ""
	}
	s.mu.Lock()
	prefs, err := s.preferences()
	if err != nil || prefs.Prediction != p || !prefs.predictionEnabled() {
		s.mu.Unlock()
		return ""
	}
	var legacy []string
	if p.Agent == "codex" {
		if pool, e := s.pool(); e == nil {
			legacy = pool.Models
		}
	}
	s.mu.Unlock()
	models, _ := candidates(target.installation, prefs, legacy)
	if !slices.Contains(models, p.Model) || ctx.Err() != nil {
		return ""
	}
	m.Outcome = "failed"
	if target.kind == "api" {
		m.Route = p.Agent + "_api"
		return target.complete(ctx, prompt, m)
	}
	dir, err := os.MkdirTemp("", "argus-prediction-*")
	if err != nil {
		return ""
	}
	defer os.RemoveAll(dir)
	if target.kind == "acp" {
		m.Route = "opencode_acp"
		return target.predictOpen(ctx, dir, prompt, m)
	}
	if l != nil && source.Agent == "codex" && source.Features.ComposerPredictions && sameHostProgram(source.Path, target.installation.Path) {
		m.Route = "codex_shared"
		return l.predictCodex(ctx, dir, target.provider, p.Model, prompt, m)
	}
	m.Route = "codex_isolated"
	return isolatedCodex(ctx, target.installation.Path, dir, target.provider, p.Model, prompt, m)
}

func (t predictionTarget) complete(ctx context.Context, prompt string, m *predictionAttempt) string {
	key := os.Getenv(t.env)
	if key == "" {
		return ""
	}
	body := encode(object{"model": t.model, "messages": []object{{"role": "user", "content": prompt}}, "max_tokens": 160, "stream": false})
	req, e := http.NewRequestWithContext(ctx, http.MethodPost, strings.TrimRight(t.base, "/")+"/chat/completions", bytes.NewReader(body))
	if e != nil {
		return ""
	}
	req.Header.Set("Authorization", "Bearer "+key)
	req.Header.Set("Content-Type", "application/json")
	client := http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	resp, e := client.Do(req)
	if e != nil {
		return ""
	}
	defer resp.Body.Close()
	var result struct {
		Usage   json.RawMessage
		Model   string
		Choices []struct {
			Message struct{ Content string }
			Finish  string `json:"finish_reason"`
		}
	}
	if resp.StatusCode != 200 || json.NewDecoder(io.LimitReader(resp.Body, 65536)).Decode(&result) != nil {
		return ""
	}
	var usage struct {
		Input  *int64 `json:"prompt_tokens"`
		Output *int64 `json:"completion_tokens"`
		Total  *int64 `json:"total_tokens"`
	}
	if json.Unmarshal(result.Usage, &usage) == nil {
		m.Input, m.Output, m.Total = usage.Input, usage.Output, usage.Total
	}
	if result.Model != t.model || len(result.Choices) != 1 || result.Choices[0].Finish != "stop" {
		return ""
	}
	m.replied = true
	return result.Choices[0].Message.Content
}

func (t predictionTarget) predictOpen(ctx context.Context, dir, prompt string, m *predictionAttempt) string {
	path, model := t.installation.Path, t.model
	cmd := openACPCommand(ctx, path, dir)
	cfg := object{"model": model, "small_model": model, "agent": object{"title": object{"disable": true}, "build": object{"prompt": predictionPrompt, "permission": object{"*": "deny"}}}, "permission": object{"*": "deny"}, "mcp": object{}, "share": "disabled", "autoupdate": false}
	cfg["enabled_providers"] = []string{t.provider}
	if t.base != "" {
		_, name, _ := strings.Cut(model, "/")
		cfg["provider"] = object{t.provider: object{"npm": "@ai-sdk/openai-compatible", "name": t.provider, "options": object{"baseURL": t.base}, "models": object{name: object{"name": name}}}}
	}
	cmd.Env = append(slices.DeleteFunc(cmd.Env, func(v string) bool { return strings.HasPrefix(v, "OPENCODE_CONFIG_CONTENT=") }), "OPENCODE_DB=:memory:", "OPENCODE_CONFIG_CONTENT="+string(encode(cfg)))
	c, err := startACP(cmd)
	if err != nil {
		return ""
	}
	defer c.close()
	if _, err = c.initialize(); err != nil {
		return ""
	}
	var session acpSession
	if c.call("session/new", object{"cwd": dir, "mcpServers": []object{}}, &session) != nil || session.SessionID == "" || session.selectModel(c, session.SessionID, model) != nil {
		return ""
	}
	var answer strings.Builder
	c.event = func(method string, id, raw json.RawMessage) any {
		var e struct {
			SessionID string
			Update    struct {
				SessionUpdate string
				Content       struct{ Text string }
			}
		}
		if method == "session/update" && json.Unmarshal(raw, &e) == nil && e.SessionID == session.SessionID && e.Update.SessionUpdate == "agent_message_chunk" && answer.Len() < 4096 {
			answer.WriteString(e.Update.Content.Text)
		}
		return nil
	}
	var response struct {
		StopReason string
		Usage      json.RawMessage
	}
	if c.call("session/prompt", object{"sessionId": session.SessionID, "prompt": []object{{"type": "text", "text": prompt}}}, &response) != nil {
		return ""
	}
	// usage_update.used is context occupancy. Only the final prompt receipt
	// carries per-request token counts.
	var usage ThreadUsage
	if json.Unmarshal(response.Usage, &usage) == nil {
		m.usage(&usage)
	}
	if response.StopReason != "end_turn" {
		return ""
	}
	m.replied = true
	return answer.String()
}
