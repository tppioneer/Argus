package live

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
)

// Catalogs are read-only. No thread, prompt or login is created to fill a menu.
func (x inputScope) nativeRows(ctx context.Context) []ToolReference {
	var rows []ToolReference
	seen := map[string]bool{}
	add := func(r ToolReference) {
		if len(rows) >= 512 || !commandName.MatchString(r.Name) || seen[r.Name] {
			return
		}
		r.Agent = x.agent
		r.Description = strings.Join(strings.Fields(r.Description), " ")
		if t := []rune(r.Description); len(t) > 140 {
			r.Description = string(t[:140])
		}
		if r.Path != "" {
			r.Stamp = inputStamp(x.root, r)
		} else {
			r.Stamp = digest(encode(r))
		}
		if r.Stamp != "" {
			rows = append(rows, r)
			seen[r.Name] = true
		}
	}
	command := func(name, desc, scope string) {
		add(ToolReference{Kind: "command", Name: name, Description: desc, Scope: scope})
	}
	switch x.agent {
	case "codex":
		f := x.info.Features
		if x.session != "" && f.CompactInput {
			command("compact", "压缩当前会话的上下文", "原生")
		}
		if f.ReviewInput {
			command("review", "审查当前分支的改动", "原生")
		}
		if !f.SkillInput {
			return rows
		}
		var data struct {
			Data []struct {
				Cwd    string
				Skills []struct {
					Name, Path, Description, Scope string
					Enabled                        bool
				}
			}
		}
		args := object{"cwds": []string{x.root}, "forceReload": true}
		if x.link != nil {
			x.link.query(ctx, "skills/list", args, &data)
		} else {
			withCodex(ctx, x.program, x.root, func(_ result, call codexRPC) { call("skills", "skills/list", args, &data) })
		}
		for _, d := range data.Data {
			if !samePath(d.Cwd, x.root) {
				continue
			}
			for _, v := range d.Skills {
				if !v.Enabled || !localPath(v.Path) {
					continue
				}
				scope := "全局"
				if v.Scope == "repo" || v.Scope == "project" {
					scope = "项目"
				}
				add(ToolReference{Kind: "skill", Name: v.Name, Description: v.Description, Scope: scope, Path: v.Path})
			}
		}
	case "zcode":
		for _, cmd := range x.zCommands(ctx) {
			scope := "自定义"
			if cmd.Source == "builtin" {
				scope = "原生"
				switch cmd.Name {
				case "compact":
					if x.session == "" {
						continue
					}
					cmd.Description = "压缩当前会话的上下文"
				case "init":
					cmd.Description = "生成或更新项目说明"
				case "goal":
					cmd.Description = "设置本次会话的目标"
				default:
					continue
				}
			} else if cmd.Source != "custom" {
				continue
			}
			command(cmd.Name, cmd.Description, scope)
		}
		x.localSkills(add)
	case "opencode-acp", "agy":
		// The ACP envelope has no universal source field. Only classify a name
		// as a skill when its local manifest also exists.
		if x.agent == "opencode-acp" || len(x.commands) > 0 {
			x.localSkills(add)
		}
		for _, v := range x.commands {
			command(v.Name, v.Description, "原生")
		}
	case "dsh":
		x.localSkills(add)
	}
	return rows
}
func (x inputScope) localSkills(add func(ToolReference)) {
	home, e := os.UserHomeDir()
	if e != nil {
		return
	}
	for _, project := range []string{x.root, ""} {
		t := nativeTarget(x.info, home, project)
		scope := "项目"
		if project == "" {
			scope = "全局"
		}
		for _, dir := range []string{t.Skills, t.Shared} {
			if !straightRoot(dir) {
				continue
			}
			entries, _ := os.ReadDir(dir)
			for _, d := range entries {
				if !d.IsDir() || !commandName.MatchString(d.Name()) {
					continue
				}
				path := filepath.Join(dir, d.Name(), "SKILL.md")
				if !straightRoot(filepath.Dir(path)) {
					continue
				}
				fi, err := os.Lstat(path)
				if err != nil || !fi.Mode().IsRegular() {
					continue
				}
				b, err := readNativeFile(path)
				if err != nil {
					continue
				}
				name, desc, ok := skillHeader(string(b), d.Name())
				if !ok {
					continue
				}
				if x.agent == "agy" || x.agent == "opencode-acp" && x.session != "" {
					found := false
					for _, cmd := range x.commands {
						if cmd.Name == name {
							found = true
							break
						}
					}
					if !found {
						continue
					}
				}
				add(ToolReference{Name: name, Description: desc, Kind: "skill", Path: path, Scope: scope})
			}
		}
	}
}
func skillHeader(raw, name string) (string, string, bool) {
	var desc string
	doc := strings.ReplaceAll(strings.TrimPrefix(raw, "\ufeff"), "\r\n", "\n")
	if strings.HasPrefix(doc, "---\n") {
		for _, line := range strings.Split(doc[4:], "\n") {
			if line == "---" {
				break
			}
			k, v, _ := strings.Cut(line, ":")
			v = strings.Trim(strings.TrimSpace(v), "'\"")
			switch k {
			case "name":
				name = v
			case "description":
				desc = v
			case "user-invocable", "user-invokable":
				if strings.EqualFold(v, "false") {
					return "", "", false
				}
			case "disable-slash-command":
				if strings.EqualFold(v, "true") {
					return "", "", false
				}
			}
		}
	}
	return name, desc, true
}
func (x inputScope) zCommands(ctx context.Context) []inputCommand {
	dir, e := os.MkdirTemp("", "argus-commands-")
	if e != nil {
		return nil
	}
	defer os.RemoveAll(dir)
	cmd := zCommand(ctx, x.program, dir)
	workspace := object{"workspacePath": x.root, "workspaceKey": digest([]byte(x.root))}
	if zDesktopLayout(x.program) {
		p, e := zDesktopProfile(x.program)
		if e != nil {
			return nil
		}
		cmd = p.command(ctx, dir, "")
		workspace = zWorkspace(x.root)
	}
	c, e := startACP(cmd)
	if e != nil {
		return nil
	}
	defer closeZDesktop(c)
	z := zPeer{pipe: c}
	var result struct {
		Workspace     struct{ WorkspacePath string }
		SlashCommands []inputCommand
	}
	if z.call("workspace/readPresentation", object{"workspace": workspace}, &result) != nil || !samePath(result.Workspace.WorkspacePath, x.root) {
		return nil
	}
	return result.SlashCommands
}
func readCommandUpdate(data json.RawMessage) (string, []inputCommand) {
	var v struct {
		SessionID string
		Update    struct {
			SessionUpdate     string
			AvailableCommands []inputCommand
		}
	}
	if json.Unmarshal(data, &v) != nil || v.Update.SessionUpdate != "available_commands_update" || len(v.Update.AvailableCommands) > 1024 {
		return "", nil
	}
	return v.SessionID, v.Update.AvailableCommands
}
