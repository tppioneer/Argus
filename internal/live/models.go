package live

import (
	"argus.local/desktop/internal/agent"
	"bufio"
	"context"
	"encoding/json"
	"os"
	"slices"
	"strings"
	"time"
)

// Model discovery is optional. It never creates a thread, authenticates,
// sends a prompt or upgrades the capability verdict.
func discoverModels(parent context.Context, i agent.Installation) agent.Installation {
	if !i.Usable() {
		return i
	}
	ctx, cancel := context.WithTimeout(parent, 5*time.Second)
	defer cancel()
	switch i.Agent {
	case "codex":
		codexModels(ctx, &i)
	case "opencode", "opencode-acp":
		root, e := os.MkdirTemp("", "argus-models-")
		if e != nil {
			return i
		}
		defer os.RemoveAll(root)
		cmd := agentCommand(ctx, i.Path, "models")
		cmd.Dir = root
		cmd.Env = openACPCommand(ctx, i.Path, root).Env
		cmd.WaitDelay = time.Second
		prepare(cmd)
		data, e := cmd.Output()
		if e == nil {
			for _, line := range strings.Split(string(data), "\n") {
				m := strings.TrimSpace(line)
				if strings.Contains(m, "/") && modelID.MatchString(m) && !slices.Contains(i.Models, m) {
					i.Models = append(i.Models, m)
				}
			}
			if len(i.Models) > 0 {
				i.ModelSource = "OpenCode models"
			}
		}
	case "dsh":
		i.DefaultModel = "deepseek-v4-flash"
		i.ModelSource = "当前隔离配置固定模型"
	case "zcode":
		i.ModelSource = "ZCode 当前配置"
	case "agy":
		i.ModelSource = "ACP 模型选项"
	}
	if i.DefaultModel != "" && !slices.Contains(i.Models, i.DefaultModel) {
		i.Models = append([]string{i.DefaultModel}, i.Models...)
	}
	return i
}

func codexModels(ctx context.Context, i *agent.Installation) {
	dir, e := os.MkdirTemp("", "argus-models-")
	if e != nil {
		return
	}
	defer os.RemoveAll(dir)
	withCodex(ctx, i.Path, dir, func(_ result, call codexRPC) {
		var cfg struct{ Config struct{ Model string } }
		if call("config", "config/read", object{"includeLayers": false, "cwd": dir}, &cfg) && modelID.MatchString(cfg.Config.Model) {
			i.DefaultModel = cfg.Config.Model
			i.ModelSource = "Codex 当前配置"
		}
		cursor := ""
		seen := map[string]bool{}
		for !seen[cursor] {
			seen[cursor] = true
			params := object{"limit": 100, "includeHidden": false}
			if cursor != "" {
				params["cursor"] = cursor
			}
			var page struct {
				Data []struct {
					Model, ID         string
					IsDefault, Hidden bool
				}
				NextCursor string
			}
			if !call("models", "model/list", params, &page) {
				return
			}
			for _, m := range page.Data {
				name := m.Model
				if name == "" {
					name = m.ID
				}
				if m.Hidden || !modelID.MatchString(name) || slices.Contains(i.Models, name) {
					continue
				}
				i.Models = append(i.Models, name)
				if m.IsDefault && i.DefaultModel == "" {
					i.DefaultModel = name
				}
			}
			if len(i.Models) > 0 {
				i.ModelSource = "Codex model/list"
			}
			cursor = page.NextCursor
		}
	})
}

type codexRPC func(id, method string, params object, result any) bool

func withCodex(ctx context.Context, path, dir string, use func(result, codexRPC)) {
	cmd := codexServer(ctx, path, dir)
	in, e := cmd.StdinPipe()
	if e != nil {
		return
	}
	out, e := cmd.StdoutPipe()
	if e != nil {
		return
	}
	cmd.WaitDelay = time.Second
	if cmd.Start() != nil {
		return
	}
	release, e := supervise(cmd)
	if e != nil {
		cmd.Process.Kill()
		cmd.Wait()
		return
	}
	defer func() { in.Close(); cmd.Wait(); release() }()
	reader := bufio.NewScanner(out)
	reader.Buffer(nil, 32<<20)
	write := json.NewEncoder(in)
	call := func(id, method string, params object, result any) bool {
		if write.Encode(object{"id": id, "method": method, "params": params}) != nil {
			return false
		}
		for reader.Scan() {
			var f frame
			if json.Unmarshal(reader.Bytes(), &f) != nil {
				return false
			}
			if string(f.ID) != `"`+id+`"` {
				continue
			}
			return len(f.Error) == 0 && json.Unmarshal(f.Result, result) == nil
		}
		return false
	}
	var handshake result
	if !call("init", "initialize", object{"clientInfo": object{"name": "argus", "version": "1"}, "capabilities": object{"experimentalApi": true}}, &handshake) || write.Encode(object{"method": "initialized"}) != nil {
		return
	}
	use(handshake, call)
}
