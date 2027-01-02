package live

import (
	"context"

	"encoding/json"
	"errors"

	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

func openV2(version string) bool {
	return strings.HasPrefix(strings.TrimPrefix(version, "opencode v"), "2.")
}

func openPolicyCommand(ctx context.Context, path, root, version string, hostTools ...string) (*exec.Cmd, error) {
	if !openV2(version) {
		cmd := openACPCommand(ctx, path, root)
		if len(hostTools) > 0 {
			perm := object{"*": "deny"}
			for _, name := range hostTools {
				perm["argus_"+name] = "allow"
			}
			cmd.Env[len(cmd.Env)-1] = "OPENCODE_CONFIG_CONTENT=" + string(encode(object{"permission": perm, "mcp": object{}, "share": "disabled", "autoupdate": false}))
		}
		return cmd, nil
	}
	rules := []object{}
	for _, name := range []string{"*", "shell", "subagent", "external_directory"} {
		rules = append(rules, object{"action": name, "resource": "*", "effect": "deny"})
	}
	for _, name := range hostTools {
		rules = append(rules, object{"action": "argus_" + name, "resource": "*", "effect": "allow"})
	}
	file := filepath.Join(root, "opencode.json")
	if st, e := os.Lstat(file); e == nil && !st.Mode().IsRegular() {
		return nil, stale
	}
	tmp, e := os.CreateTemp(root, ".argus-*")
	if e != nil {
		return nil, e
	}
	defer os.Remove(tmp.Name())
	_, e = tmp.Write(encode(object{"permissions": rules}))
	if closeErr := tmp.Close(); e != nil || closeErr != nil {
		return nil, stale
	}
	if e = os.Rename(tmp.Name(), file); e != nil {
		return nil, e
	}
	config := filepath.Join(root, "config")
	command := func(args ...string) *exec.Cmd {
		cmd := agentCommand(ctx, path, args...)
		cmd.Dir = root
		cmd.Env = append(isolatedEnv("OPENCODE_", "XDG_CONFIG_HOME="), "XDG_CONFIG_HOME="+config)
		return cmd
	}
	check := command("debug", "config", "--standalone")
	prepare(check)
	raw, e := check.Output()
	var sources []struct {
		Type, Path string
		Info       map[string]json.RawMessage
	}
	issue := errors.New("OpenCode 2.x 专用权限未核实，请检查配置来源")
	if e != nil || json.Unmarshal(raw, &sources) != nil {
		return nil, issue
	}
	matched := false
	for _, src := range sources {
		if src.Type == "directory" && strings.EqualFold(filepath.Clean(src.Path), filepath.Join(config, "opencode")) {
			continue
		}
		if src.Type == "document" && strings.EqualFold(filepath.Clean(src.Path), file) {
			var got []object
			if json.Unmarshal(src.Info["permissions"], &got) != nil || string(encode(got)) != string(encode(rules)) || len(src.Info) != 1 {
				return nil, issue
			}
			matched = true
			continue
		}
		if src.Type == "document" && strings.EqualFold(filepath.Clean(src.Path), filepath.Join(config, "opencode", "opencode.json")) && len(src.Info) == 1 && src.Info["providers"] != nil {
			continue
		}
		return nil, issue
	}
	if !matched {
		return nil, issue
	}
	return command("acp"), nil
}
