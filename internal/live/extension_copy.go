package live

import (
	"os"
	"path/filepath"
	"strings"
	"time"
)

// A preview grants no path authority to the client. Tickets bind one verified
// source, destination and disclosure choice without retaining credential bytes.
type CopyRequest struct {
	Project, Destination, Group, Source string
	Auth                                bool
}
type CopyOrigin struct {
	ID, Target, Provider string
	Modified             int64
}
type CopyChoice struct {
	Target, Agent, Path, Status, Ticket string
	Overwrite, Shared                   bool
}
type CopyPreview struct {
	Sources   []CopyOrigin
	Targets   []CopyChoice
	Source    string
	Different bool
}
type CopyResult struct {
	OK     bool
	Status string
}
type copyTicket struct {
	request          CopyRequest
	target, revision string
	expires          time.Time
}
type copyInput struct {
	item    NativeItem
	target  ToolTarget
	stamp   string
	service mcpTransfer
	files   skillFiles
}

func skillGroup(path, name string) string {
	// A published skill uses the directory slug plus the optional manifest name.
	key := name
	if straightRoot(path) {
		manifest := filepath.Join(path, "SKILL.md")
		if fi, e := os.Lstat(manifest); e == nil && fi.Mode().IsRegular() && fi.Size() <= 64<<10 {
			if b, e := readNativeFile(manifest); e == nil {
				text := strings.ReplaceAll(string(b), "\r\n", "\n")
				if strings.HasPrefix(text, "---\n") {
					for _, line := range strings.Split(text[4:], "\n") {
						if line == "---" {
							break
						}
						if v, ok := strings.CutPrefix(line, "name:"); ok {
							key = strings.Trim(strings.TrimSpace(v), "'\"")
							break
						}
					}
				}
			}
		}
	}
	return digest(encode([]string{"skill", name, key}))
}

func copyProduct(id string) string {
	if id == "opencode-acp" {
		return "opencode"
	}
	return id
}
func configFile(path string) bool {
	if !straightRoot(filepath.Dir(path)) {
		return false
	}
	f, e := os.Lstat(path)
	return os.IsNotExist(e) || e == nil && f.Mode().IsRegular()
}

func validCopyName(name string) bool {
	return nativeLabel.MatchString(name) && filepath.IsLocal(name) && filepath.Base(name) == name &&
		!strings.ContainsAny(name, "/\\:") && strings.TrimRight(name, ". ") == name && !strings.HasPrefix(name, ".")
}

func readCopy(t ToolTarget, i NativeItem, auth bool) (copyInput, int64, error) {
	in := copyInput{item: i, target: t}
	var mod int64
	if !validCopyName(i.Name) {
		return in, 0, unavailable
	}
	switch i.Kind {
	case "skill":
		if !straightRoot(i.path) {
			return in, 0, unavailable
		}
		files, _, e := readSkill(ToolRequest{Source: i.path, Mode: "folder"})
		if e != nil {
			return in, 0, e
		}
		for name := range files {
			if f, e := os.Stat(filepath.Join(i.path, name)); e == nil {
				mod = max(mod, f.ModTime().Unix())
			}
		}
		in.files = files
		in.stamp = files.stamp()
	case "mcp":
		if !configFile(i.path) {
			return in, 0, unavailable
		}
		v, e := transferableMCP(t, i, auth)
		if e != nil {
			return in, 0, e
		}
		in.service = v
		in.stamp = digest(encode(v))
		if f, e := os.Stat(i.path); e == nil {
			mod = f.ModTime().Unix()
		}
	default:
		return in, 0, unavailable
	}
	return in, mod, nil
}

func (s *Service) copySources(q CopyRequest) (CopyPreview, copyInput, error) {
	p := CopyPreview{Sources: []CopyOrigin{}, Targets: []CopyChoice{}}
	var chosen copyInput
	c, e := s.ReadNativeCatalog(q.Project)
	if e != nil {
		return p, chosen, e
	}
	// Prefer the selected instance when several clients read the same source.
	seen := map[string]bool{}
	for n, i := range c.Items {
		if i.ID == q.Source {
			c.Items[0], c.Items[n] = i, c.Items[0]
			break
		}
	}
	for _, i := range c.Items {
		if i.Group != q.Group || i.Kind == "plugin" || i.State == "已遮蔽" || seen[i.path] {
			continue
		}
		for _, t := range c.Targets {
			if t.ID != i.TargetID {
				continue
			}
			input, modified, e := readCopy(t, i, q.Auth)
			if e != nil {
				continue
			}
			seen[i.path] = true
			p.Sources = append(p.Sources, CopyOrigin{i.ID, t.ID, i.Provider, modified})
			if chosen.stamp != "" && chosen.stamp != input.stamp {
				p.Different = true
			}
			if chosen.stamp == "" || q.Source == i.ID {
				chosen = input
			}
		}
	}
	if chosen.stamp == "" || (q.Source != "" && chosen.item.ID != q.Source) {
		return p, chosen, unavailable
	}
	if !p.Different || q.Source != "" {
		p.Source = chosen.item.ID
	}
	return p, chosen, nil
}

type copyWrite struct {
	CopyChoice
	before, revision string
	patch            []byte
}

func planCopy(in copyInput, t ToolTarget) copyWrite {
	name := in.item.Name
	w := copyWrite{CopyChoice: CopyChoice{Target: t.ID, Agent: t.Agent, Status: "需在原端添加"}}
	if copyProduct(t.Agent) == copyProduct(in.target.Agent) {
		return w
	}
	if in.item.Kind == "skill" {
		w.Path = filepath.Join(t.Skills, name)
		w.Shared = t.Skills == t.Shared
		if !straightRoot(w.Path) {
			return w
		}
		if strings.EqualFold(physical(in.item.path), physical(w.Path)) {
			w.Status = "已共享"
			return w
		}
		if _, e := os.Lstat(w.Path); e == nil {
			if skillGroup(w.Path, name) != in.item.Group {
				w.Status = "同名技能冲突"
				return w
			}
			old, _, e := readSkill(ToolRequest{Mode: "folder", Source: w.Path})
			if e != nil {
				return w
			}
			w.before = old.stamp()
			if w.before == in.stamp {
				w.Status = "已安装"
				return w
			}
			if !straightRoot(filepath.Join(filepath.Dir(t.Skills), ".argus-skill-backups")) {
				return w
			}
			w.Overwrite = true
		} else if !os.IsNotExist(e) {
			return w
		} else if !w.Shared {
			shared := filepath.Join(t.Shared, name)
			if straightRoot(shared) {
				if files, _, e := readSkill(ToolRequest{Mode: "folder", Source: shared}); e == nil && files.stamp() == in.stamp {
					w.Status = "已共享"
					return w
				}
			}
		}
	} else {
		if t.Agent == "dsh" || !toolName.MatchString(name) {
			return w
		}
		if strings.HasPrefix(t.Agent, "opencode") && strings.HasSuffix(t.Config, ".json") && regularProgram(t.Config+"c") {
			if regularProgram(t.Config) {
				return w
			}
			t.Config += "c"
		}
		w.Path = t.Config
		if !configFile(t.Config) {
			return w
		}
		w.before = configStamp(t.Config)
		if w.before == "unreadable" {
			return w
		}
		for _, i := range toolCatalog([]ToolTarget{t}).Items {
			if i.Kind == "mcp" && strings.EqualFold(i.Name, name) {
				w.Status = "已配置"
				if in.item.Group != i.Group {
					w.Status = "同名服务冲突"
				}
				return w
			}
			if t.Agent == "zcode" && i.Provider == "兼容目录" {
				w.Status = "可能遮蔽兼容配置"
				return w
			}
		}
		var e error
		w.patch, e = mcpPatch(t, name, in.service)
		if e != nil {
			return w
		}
	}
	w.Status = ""
	w.revision = digest(encode([]string{in.stamp, t.ID, physical(w.Path), w.before, digest(w.patch)}))
	return w
}

func (s *Service) PreviewToolCopy(q CopyRequest) (CopyPreview, error) {
	p, input, e := s.copySources(q)
	if e != nil || p.Source == "" {
		return p, e
	}
	q.Source = p.Source
	targets, e := s.ListToolTargets(q.Destination)
	if e != nil {
		return p, e
	}
	var writes []copyWrite
	seen := map[string]bool{}
	for _, t := range targets {
		if copyProduct(t.Agent) == copyProduct(input.target.Agent) {
			continue
		}
		w := planCopy(input, t)
		key := strings.ToLower(w.Path)
		if key != "" && seen[key] {
			continue
		}
		seen[key] = true
		writes = append(writes, w)
	}
	x := &s.extensions
	x.mu.Lock()
	defer x.mu.Unlock()
	if x.copies == nil {
		x.copies = map[string]copyTicket{}
	}
	now := time.Now()
	for id, v := range x.copies {
		if !now.Before(v.expires) {
			delete(x.copies, id)
		}
	}
	if len(x.copies)+len(writes) > 512 {
		return p, unavailable
	}
	for _, w := range writes {
		if w.revision != "" {
			w.Ticket = uid()
			x.copies[w.Ticket] = copyTicket{q, w.Target, w.revision, now.Add(10 * time.Minute)}
		}
		p.Targets = append(p.Targets, w.CopyChoice)
	}
	return p, nil
}

func (s *Service) ConfirmToolCopy(ticket string, overwrite bool) (CopyResult, error) {
	x := &s.extensions
	x.mu.Lock()
	defer x.mu.Unlock()
	c, ok := x.copies[ticket]
	delete(x.copies, ticket)
	if !ok || time.Now().After(c.expires) {
		return CopyResult{}, reviewAgain
	}
	q := c.request
	_, in, e := s.copySources(q)
	if e != nil {
		return CopyResult{}, reviewAgain
	}
	t, e := s.toolTarget(q.Destination, c.target)
	if e != nil {
		return CopyResult{}, reviewAgain
	}
	w := planCopy(in, t)
	if w.revision == "" || w.revision != c.revision || w.Overwrite != overwrite {
		return CopyResult{}, reviewAgain
	}
	r := ToolReceipt{ID: uid(), Name: in.item.Name, Target: t.ID, Project: q.Destination, Kind: in.item.Kind, Action: "install", Status: "复制待核对", Checked: time.Now().Unix()}
	if s.saveToolReceipt(r) != nil {
		return CopyResult{}, unavailable
	}
	if r.Kind == "mcp" {
		if writeMCP(w.Path, w.before, w.patch) {
			r.Status = "配置已回读 · 请在原端核对连接"
			r.After = digest(w.patch)
		}
	} else if w.Overwrite {
		r.Action = "update"
		maintainNative(ToolPlan{target: t, ID: r.ID, Action: r.Action, Destination: w.Path, Route: "已备份并覆盖", Summary: in.stamp, request: ToolRequest{Mode: "folder", Source: in.item.path}}, &r)
	} else {
		r.Status, r.After = copySkill(w.Path, in.files)
		r.Owned = r.After != ""
	}
	if e := s.saveToolReceipt(r); e != nil {
		return CopyResult{}, e
	}
	return CopyResult{r.After != "", r.Status}, nil
}
