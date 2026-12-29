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

// Complete the catalog after adapter inspection. ACP and ZCode also
// return model options in their isolated, prompt-free readiness snapshots.
func discoverModels(parent context.Context, i agent.Installation) agent.Installation {
	if !i.Usable() {
		return i
	}
	budget := 5 * time.Second
	if i.Agent == "codex" {
		budget = 10 * time.Second
	}
	if i.Agent == "opencode" || i.Agent == "opencode-acp" {
		budget = 15 * time.Second
	}
	ctx, cancel := context.WithTimeout(parent, budget)
	defer cancel()
	switch i.Agent {
	case "codex":
		codexModels(ctx, &i)
	case "opencode", "opencode-acp":
		root, e := os.MkdirTemp("", "argus-models-")
		if e != nil {
			i.ModelIssue = "无法准备模型检测目录"
			return i
		}
		defer os.RemoveAll(root)
		cmd := agentCommand(ctx, i.Path, "models")
		cmd.Dir = root
		if openV2(i.Version) {
			acp, e := openPolicyCommand(ctx, i.Path, root, i.Version, false)
			if e != nil {
				i.ModelIssue = e.Error()
				return i
			}
			cmd.Args = append(cmd.Args, "--standalone")
			cmd.Env = acp.Env
			e = openModelNames(&i, cmd)
			if e == nil {
				openACPCatalog(acp, root, &i)
			}
			if e != nil {
				i.ModelIssue = "OpenCode 模型检测失败"
			}
		} else {
			if i.Agent == "opencode" {
				// Run reads the installed provider profile; isolate the probe from the project.
				cmd.Env = append(os.Environ(), "OPENCODE_DISABLE_PROJECT_CONFIG=1", "OPENCODE_DISABLE_AUTOUPDATE=1", "OPENCODE_DISABLE_DEFAULT_PLUGINS=1", "OPENCODE_DISABLE_MODELS_FETCH=1")
			} else {
				cmd.Env = openACPCommand(ctx, i.Path, root).Env
			}
			if openCatalog(ctx, &i, root, cmd) != nil {
				i.ModelIssue = "OpenCode 模型检测失败"
			}
		}
		if i.ModelIssue != "" && ctx.Err() != nil {
			i.ModelIssue = "OpenCode 模型检测超时"
		}
		if i.ModelIssue == "" {
			i.ModelSource = "OpenCode models"
		}
		if i.Agent == "opencode" && !i.SupportsVariant {
			i.Features.Effort = false
			i.Reasoning = nil
		}
	}
	if i.DefaultModel != "" && !slices.Contains(i.Models, i.DefaultModel) {
		i.Models = append([]string{i.DefaultModel}, i.Models...)
	}
	return i
}

func codexModels(ctx context.Context, i *agent.Installation) {
	start := time.Now()
	trace := &agent.ModelProbe{Config: "未读取", List: "未读取"}
	i.ModelProbe = trace
	i.ModelIssue = "Codex 模型目录未取得，请重试检测"
	defer func() {
		trace.TotalMs = time.Since(start).Milliseconds()
		if i.ModelIssue != "" && ctx.Err() != nil {
			i.ModelIssue = "Codex 模型目录检测超时，请重试检测"
		}
	}()
	dir, e := os.MkdirTemp("", "argus-models-")
	if e != nil {
		return
	}
	defer os.RemoveAll(dir)
	withCodex(ctx, i.Path, dir, func(_ result, call codexRPC) {
		var cfg struct {
			Config struct {
				Model  string
				Effort string `json:"model_reasoning_effort"`
			}
		}
		t := time.Now()
		trace.Config = "读取失败"
		if call("config", "config/read", object{"includeLayers": false, "cwd": dir}, &cfg) {
			trace.Config = "已读取"
			if modelID.MatchString(cfg.Config.Model) {
				i.DefaultModel = cfg.Config.Model
				i.ModelSource = "Codex 当前配置"
			}
		}
		trace.ConfigMs = time.Since(t).Milliseconds()
		t = time.Now()
		defer func() { trace.ListMs = time.Since(t).Milliseconds() }()
		trace.List = "读取失败"
		// Publish the catalog as a whole. Never route against only the first page.
		target := i
		next := *target
		next.Models = nil
		next.Reasoning = nil
		i = &next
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
					Model, ID                 string
					SupportedReasoningEfforts []struct{ ReasoningEffort string }
					IsDefault, Hidden         bool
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
				if i.Features.Effort {
					for _, option := range m.SupportedReasoningEfforts {
						level := strings.TrimSpace(option.ReasoningEffort)
						if level == "" || slices.Contains(i.Reasoning[name], level) {
							continue
						}
						if i.Reasoning == nil {
							i.Reasoning = make(map[string][]string)
						}
						i.Reasoning[name] = append(i.Reasoning[name], level)
					}
				}
				if m.IsDefault && i.DefaultModel == "" {
					i.DefaultModel = name
				}
			}
			cursor = page.NextCursor
			if cursor == "" {
				if len(i.Models) == 0 {
					trace.List = "目录为空"
					target.ModelIssue = "Codex 模型列表为空，请核对登录状态后重试"
					return
				}
				trace.List = "已读取"
				i.ModelSource = "Codex model/list"
				i.ModelIssue = ""
				if slices.Contains(i.Reasoning[i.DefaultModel], cfg.Config.Effort) {
					i.NativeEffort = cfg.Config.Effort
				}
				*target = *i
				return
			}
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
