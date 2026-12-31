package live

import (
	"encoding/json"
	"errors"
	"net"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"

	"argus.local/desktop/internal/agent"
	"go.yaml.in/yaml/v3"
)

// Do not replace native profiles with controller permissions. These overrides
// apply only to the Argus task process, including material-only workers.
func restrictDelegation(cmd *exec.Cmd, n *nativeTurn) error {
	if restrict := channelFor(n.agent).bot.restrict; restrict != nil {
		return restrict(cmd, n)
	}
	return nil
}
func restrictOpenWorker(cmd *exec.Cmd, n *nativeTurn) error {
	restrictOpenTasks(cmd, n.version)
	return nil
}
func restrictDSHWorker(cmd *exec.Cmd, n *nativeTurn) error {
	path := filepath.Join(n.root, "worker-role.json")
	if err := os.WriteFile(path, encode(disableDshDelegation()), 0600); err != nil {
		return err
	}
	cmd.Args = append(cmd.Args, "--patch", path)
	return nil
}

func restrictOpenTasks(cmd *exec.Cmd, version string) {
	// 2.x uses a different rule format. Preserve existing native policies.
	if !openV2(version) && os.Getenv("OPENCODE_PERMISSION") == "" {
		cmd.Env = append(cmd.Environ(), `OPENCODE_PERMISSION={"task":"deny"}`)
	}
}

func disableDshDelegation() []object {
	var rows []object
	for _, id := range strings.Fields("subagent agent-team tool-agent-team subagent-spawn-in-process subagent-fork-in-process tool-subagent-control tool-subagent tool-subagent-fork workflow-ptc tool-workflow") {
		rows = append(rows, object{"id": id, "disabled": true})
	}
	return rows
}

var errBotRoute = errors.New("无法在隔离主控中复用模型配置，请核对原生服务地址、模型及环境变量引用")
var routeKey = regexp.MustCompile(`^[A-Za-z_][A-Za-z0-9_]{0,127}$`)

func validEndpoint(raw string) bool {
	u, e := url.Parse(raw)
	if e != nil || u.Hostname() == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" || strings.ContainsAny(raw, "{}$") {
		return false
	}
	return u.Scheme == "https" || u.Scheme == "http" && (u.Hostname() == "localhost" || net.ParseIP(u.Hostname()).IsLoopback())
}

func userConfigPath(id string) (string, error) {
	home, e := os.UserHomeDir()
	if e != nil {
		return "", e
	}
	return nativeTarget(agent.Installation{Agent: id}, home, "").Config, nil
}

// DSH overlays whole rows, with the user-wide patch applied last. Only
// reconstruct typed model fields. Never copy arbitrary YAML, scripts, tools,
// request headers or resolved credentials into a controller.
type dshRoute struct {
	API    string `yaml:"api" json:"api"`
	Base   string `yaml:"baseURL" json:"baseURL"`
	Key    string `yaml:"apiKeyEnv" json:"apiKeyEnv"`
	Models []struct {
		ID     string `yaml:"id" json:"id"`
		Window int    `yaml:"contextWindow" json:"contextWindow,omitempty"`
	} `yaml:"models" json:"models"`
}

func dshProfiles() ([]object, error) {
	path, err := userConfigPath("dsh")
	if err != nil {
		return nil, err
	}
	var routes map[string]dshRoute
	var provider, model string
	for _, file := range []string{path, filepath.Join(filepath.Dir(filepath.Dir(filepath.Dir(path))), "cordis.patch.yml")} {
		data, err := readNativeFile(file)
		if os.IsNotExist(err) {
			continue
		}
		if err != nil {
			return nil, errBotRoute
		}
		var rows []struct {
			ID       string
			Disabled bool
			Config   yaml.Node
		}
		if yaml.Unmarshal(data, &rows) != nil {
			return nil, errBotRoute
		}
		for _, r := range rows {
			if r.ID != "acp" && r.ID != "llm-pi-ai" {
				continue
			}
			var cfg struct {
				Provider, Model string
				Providers       map[string]dshRoute
			}
			if !r.Disabled && r.Config.Kind != 0 && r.Config.Decode(&cfg) != nil {
				return nil, errBotRoute
			}
			switch r.ID {
			case "llm-pi-ai":
				routes = cfg.Providers
			case "acp":
				provider, model = cfg.Provider, cfg.Model
			}
		}
	}
	allowed := make(map[string]dshRoute)
	selected := false
	for id, route := range routes {
		if !toolName.MatchString(id) || id == "deepseek-official" || !validEndpoint(route.Base) || !routeKey.MatchString(route.Key) || os.Getenv(route.Key) == "" {
			continue
		}
		switch route.API {
		case "openai-responses", "openai-completions", "anthropic-messages":
		default:
			continue
		}
		models := route.Models[:0]
		for _, m := range route.Models {
			if modelID.MatchString(m.ID) {
				models = append(models, m)
				if id == provider && m.ID == model {
					selected = true
				}
			}
		}
		if len(models) > 0 {
			route.Models = models
			allowed[id] = route
		}
	}
	var patch []object
	if len(allowed) > 0 {
		patch = append(patch, object{"id": "llm-pi-ai", "config": object{"providers": allowed}})
	}
	if provider != "" && provider != "deepseek-official" {
		if !selected {
			return nil, errBotRoute
		}
		patch = append(patch, object{"id": "acp", "config": object{"provider": provider, "model": model}})
	}
	return patch, nil
}

// For custom OpenCode endpoints select a single known built-in provider.
// Unrelated configuration and native execution policy stay outside the host.
func prepareOpenHost(n *nativeTurn) error {
	id, name, ok := strings.Cut(n.model, "/")
	if !ok || !toolName.MatchString(id) || !modelID.MatchString(name) {
		return nil
	}
	user, err := userConfigPath("opencode-acp")
	if err != nil {
		return err
	}
	cfg, e := nativeConfig(user)
	if e != nil {
		return errBotRoute
	}
	var out object
	if openV2(n.version) {
		item := nativeMap(nativeMap(cfg["providers"])[id])
		if item == nil {
			return nil
		}
		pkg, _ := item["package"].(string)
		if pkg != "@opencode/ai/providers/openai" && pkg != "@opencode/ai/providers/openai-compatible" {
			return errBotRoute
		}
		base, _ := nativeMap(item["settings"])["baseURL"].(string)
		keys := toolStrings(item["env"])
		if len(keys) != 1 || !routeKey.MatchString(keys[0]) || !validEndpoint(base) {
			return errBotRoute
		}
		key, _ := nativeMap(nativeMap(item["models"])[name])["modelID"].(string)
		if key == "" {
			key = name
		}
		if !modelID.MatchString(key) {
			return errBotRoute
		}
		out = object{"providers": object{id: object{"env": keys, "package": pkg, "settings": object{"baseURL": base}, "models": object{name: object{"modelID": key}}}}}
	} else {
		item := nativeMap(nativeMap(cfg["provider"])[id])
		if item == nil {
			return nil
		}
		pkg, _ := item["npm"].(string)
		if pkg == "" && item["options"] == nil {
			return nil
		}
		if pkg != "@ai-sdk/openai" && pkg != "@ai-sdk/openai-compatible" {
			return errBotRoute
		}
		opt := nativeMap(item["options"])
		base, _ := opt["baseURL"].(string)
		key, _ := opt["apiKey"].(string)
		if !validEndpoint(base) || !strings.HasPrefix(key, "{env:") || !strings.HasSuffix(key, "}") || !routeKey.MatchString(key[5:len(key)-1]) {
			return errBotRoute
		}
		model := object{"name": name}
		if alias, ok := nativeMap(nativeMap(item["models"])[name])["id"].(string); ok && modelID.MatchString(alias) {
			model["id"] = alias
		}
		out = object{"enabled_providers": []string{id}, "provider": object{id: object{"npm": pkg, "name": id, "options": object{"baseURL": base, "apiKey": key}, "models": object{name: model}}}}
	}
	dir := filepath.Join(n.root, "config", "opencode")
	if e = os.MkdirAll(dir, 0700); e != nil {
		return e
	}
	data, e := json.Marshal(out)
	if e != nil {
		return e
	}
	return os.WriteFile(filepath.Join(dir, "opencode.json"), data, 0600)
}
