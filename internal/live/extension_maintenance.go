package live

import (
	"os"
	"path/filepath"
	"strings"
	"time"
)

func (s *Service) prepareChange(t ToolTarget, q ToolRequest) (ToolPlan, error) {
	if q.Action == "install" {
		return planNative(t, q)
	}
	p := ToolPlan{ID: uid(), Action: q.Action, Name: q.Name, Kind: q.Kind, Mode: q.Mode, Destination: t.Config, request: q, target: t, Expires: time.Now().Add(time.Minute * 10).Unix()}
	rows, e := s.ReadNativeOperation(t.ID)
	if e != nil {
		return p, e
	}
	var previous ToolReceipt
	for _, r := range rows {
		if r.Name == q.Name && r.Kind == q.Kind && r.Owned {
			previous = r
			break
		}
	}
	if previous.ID == "" || previous.ID != q.Previous || previous.Project != q.Project || previous.After == "" {
		return p, reviewAgain
	}
	p.Summary = q.Name
	var current string
	switch q.Kind {
	case "skill":
		if !straightRoot(t.Skills) || !toolName.MatchString(q.Name) {
			return p, reviewAgain
		}
		root := physical(t.Skills)
		p.Destination = filepath.Join(root, q.Name)
		backup := filepath.Join(filepath.Dir(root), ".argus-skill-backups")
		if !straightRoot(backup) {
			return p, reviewAgain
		}
		p.Notice = "影响使用此目录的所有客户端。完整目录移入同一范围的备份区，保留其他技能。"
		switch q.Action {
		case "remove", "update":
			if previous.Action == "remove" || !straightRoot(p.Destination) {
				return p, reviewAgain
			}
			files, _, e := readSkill(ToolRequest{Mode: "folder", Source: p.Destination})
			if e != nil {
				return p, e
			}
			current = files.stamp()
			p.Route = "移除并备份"
			if q.Action == "update" {
				next, _, e := readSkill(q)
				if e != nil || q.Mode != "folder" {
					return p, reviewAgain
				}
				p.Summary = q.Source + " · " + next.stamp()
				p.Route = "备份并更新"
			}
		case "restore":
			if previous.Action != "remove" && previous.Action != "update" {
				return p, reviewAgain
			}
			path := filepath.Join(backup, previous.ID)
			if !straightRoot(path) {
				return p, reviewAgain
			}
			files, _, e := readSkill(ToolRequest{Mode: "folder", Source: path})
			if e != nil || files.stamp() != previous.Backup {
				return p, reviewAgain
			}
			if previous.Action == "remove" {
				if _, e = os.Lstat(p.Destination); !os.IsNotExist(e) {
					return p, reviewAgain
				}
				current = "removed"
			} else {
				original, _, e := readSkill(ToolRequest{Mode: "folder", Source: p.Destination})
				if e != nil {
					return p, e
				}
				current = original.stamp()
			}
			p.Route = "还原原生技能"
		default:
			return p, unavailable
		}
	case "mcp":
		if t.Scope != "user" || !t.has("mcp "+q.Action) || !(q.Action == "remove" || t.Agent == "agy" && (q.Action == "enable" || q.Action == "disable")) {
			return p, unavailable
		}
		current = configStamp(t.Config)
		p.Route = map[string]string{"remove": "移除原生注册", "enable": "启用服务", "disable": "停用服务"}[q.Action]
		p.Notice = "只变更选中的服务，不移除软件包、共享依赖或登录。无自动还原。"
	default:
		return p, unavailable
	}
	if current != previous.After {
		return p, reviewAgain
	}
	p.Revision = digest(encode([]string{t.ID, p.Destination, previous.ID, current, p.Summary, q.Action}))
	return p, nil
}
func maintainNative(p ToolPlan, r *ToolReceipt) {
	t := p.target
	r.Status = "原端变更待复查"
	if p.Kind == "mcp" {
		if _, e := nativeRun(t.program, t.root, "mcp", p.Action, p.Name); e != nil {
			return
		}
		m, e := nativeConfig(t.Config)
		if e != nil {
			return
		}
		key := "mcpServers"
		if t.Agent == "codex" {
			key = "mcp_servers"
		}
		item := nativeMap(nativeMap(m[key])[p.Name])
		if p.Action == "remove" && item != nil || p.Action != "remove" && (item == nil || (item["disabled"] == true) != (p.Action == "disable")) {
			return
		}
		r.Status = p.Route + " · 已回读"
		r.After = configStamp(t.Config)
		r.Owned = p.Action != "remove"
		return
	}
	dest := p.Destination
	backup := filepath.Join(filepath.Dir(filepath.Dir(dest)), ".argus-skill-backups")
	if os.MkdirAll(backup, 0700) != nil {
		return
	}
	stored := filepath.Join(backup, p.ID)
	prior := filepath.Join(backup, p.request.Previous)
	var files skillFiles
	if p.Action == "update" {
		files, _, _ = readSkill(p.request)
		if files == nil || !strings.HasSuffix(p.Summary, files.stamp()) {
			return
		}
	}
	moved := false
	if _, e := os.Lstat(dest); e == nil {
		if os.Rename(dest, stored) != nil {
			return
		}
		moved = true
		original, _, err := readSkill(ToolRequest{Mode: "folder", Source: stored})
		if err != nil {
			os.Rename(stored, dest)
			return
		}
		r.Backup = original.stamp()
	}
	switch p.Action {
	case "restore":
		if os.Rename(prior, dest) == nil {
			f, _, e := readSkill(ToolRequest{Mode: "folder", Source: dest})
			if e == nil {
				r.After = f.stamp()
			}
		}
	case "remove":
		if moved {
			r.After = "removed"
		}
	case "update":
		if moved {
			_, r.After = copySkill(dest, files)
		}
	}
	if r.After == "" {
		if moved {
			if _, e := os.Lstat(dest); os.IsNotExist(e) {
				os.Rename(stored, dest)
			}
		}
		return
	}
	r.Owned = true
	r.Status = p.Route + " · 已核对"
}
func (s *Service) ClearToolCache() {
	s.extensions.mu.Lock()
	defer s.extensions.mu.Unlock()
	s.extensions.market = nil
}
