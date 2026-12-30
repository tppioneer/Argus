package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"errors"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"
)

// The renderer may request a project but never an arbitrary scan directory.
type InputQuery struct{ ProjectID, Session, Agent, Program, Trigger, Query string }
type inputCommand struct{ Name, Description, Source, InputHint string }
type inputScope struct {
	project, session, root, program, agent string
	info                                   agent.Installation
	link                                   *link
	commands                               []inputCommand
}
type inputCatalog struct {
	pages  map[string]*inputPage
	issued map[string]ToolReference
}
type inputPage struct {
	done  chan struct{}
	until time.Time
	rows  []ToolReference
}

var commandName = regexp.MustCompile(`^[\pL\pN_][\pL\pN_.:-]{0,95}$`)
var refsChanged = errors.New("引用或执行环境已变化，请重新选择文件、技能或指令")

func (s *Service) inputScope(q InputQuery) (inputScope, bool) {
	var x inputScope
	if s.closed || s.broken {
		return x, false
	}
	if q.Session != "" {
		a := s.sessions[q.Session]
		if a == nil || a.Archived || a.Detached || a.TaskID != "" || a.BatchID != "" || a.restrictedContext() || !a.validTree() {
			return x, false
		}
		return inputScope{a.ProjectID, q.Session, a.writeDir(), a.Program, a.Installation.Agent, a.Installation, a.link, a.inputCommands}, true
	}
	for _, p := range s.projects {
		if p.ID == q.ProjectID && p.key != "" && identity(p.Directory) == p.key {
			return inputScope{project: p.ID, root: p.Directory, agent: q.Agent, program: q.Program}, true
		}
	}
	return x, false
}
func (s *Service) SuggestReferences(id, trigger, query string) []ToolReference {
	return s.InputCandidates(InputQuery{Session: id, Trigger: trigger, Query: query})
}
func (s *Service) InputCandidates(q InputQuery) []ToolReference {
	out := []ToolReference{}
	if len(q.Query) > 320 || (q.Trigger != "@" && q.Trigger != "/" && q.Trigger != "$") {
		return out
	}
	files := q.Trigger == "@"
	s.mu.Lock()
	x, ok := s.inputScope(q)
	if !ok {
		s.mu.Unlock()
		return out
	}
	key := digest(encode([]any{x.project, x.session, x.root, x.program, x.agent, x.commands, files, x.link != nil}))
	if files {
		key = digest(encode([]string{x.project, x.root, "files"}))
	}
	c := &s.inputs
	page := c.pages[key]
	if page == nil || time.Now().After(page.until) {
		if len(c.pages) > 48 || c.pages == nil {
			c.pages = map[string]*inputPage{}
		}
		page = &inputPage{done: make(chan struct{}), until: time.Now().Add(12 * time.Second)}
		c.pages[key] = page
		s.mu.Unlock()
		if files {
			page.rows = listInputFiles(x.root)
		} else {
			known := x.program != "" && x.info.Agent == x.agent && x.info.Path == x.program && x.info.Usable()
			if !known && x.program != "" && s.catalog != nil {
				if x.agent == "codex" {
					x.info, _ = s.InspectAgent(x.agent, x.program, false)
					known = x.info.Usable() && x.info.Path == x.program && x.info.Agent == x.agent
				} else if s.catalog.Recognizes(x.agent, x.program) {
					// ACP inspection can create a probe session. Metadata lookup must not.
					x.info = agent.Installation{Agent: x.agent, Path: x.program}
					known = true
				}
			}
			if known {
				ctx, cancel := context.WithTimeout(context.Background(), 6*time.Second)
				page.rows = x.nativeRows(ctx)
				cancel()
			}
		}
		close(page.done)
	} else {
		s.mu.Unlock()
		<-page.done
	}
	query := strings.ToLower(q.Query)
	for _, r := range page.rows {
		if q.Trigger == "$" && r.Kind != "skill" {
			continue
		}
		if !strings.Contains(strings.ToLower(r.Name+" "+r.Description), query) {
			continue
		}
		out = append(out, r)
	}
	if files {
		sort.SliceStable(out, func(i, j int) bool { return fileRank(out[i].Name, query) < fileRank(out[j].Name, query) })
	}
	if len(out) > 24 {
		out = out[:24]
	}
	valid := make([]ToolReference, 0, len(out))
	rootKey := identity(x.root)
	for _, r := range out {
		if files {
			r.Stamp = inputStamp(x.root, r)
		}
		if r.Stamp == "" {
			continue
		}
		bind := []string{x.project, x.session, rootKey}
		if !files {
			bind = append(bind, x.agent, x.program)
		}
		r.ID = digest(encode([]any{bind, r}))
		valid = append(valid, r)
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	now, ok := s.inputScope(q)
	if !ok || now.root != x.root || now.program != x.program || now.agent != x.agent || now.session != x.session || now.project != x.project {
		return nil
	}
	if c.issued == nil || len(c.issued) > 8192 {
		c.issued = map[string]ToolReference{}
	}
	for _, r := range valid {
		c.issued[r.ID] = r
	}
	return valid
}
func fileRank(path, q string) int {
	base := strings.ToLower(filepath.Base(path))
	if base == q {
		return 0
	}
	if strings.HasPrefix(base, q) {
		return 1
	}
	if strings.Contains(base, q) {
		return 2
	}
	return 3
}
func listInputFiles(root string) []ToolReference {
	var out []ToolReference
	dirs := []string{""}
	deadline := time.Now().Add(1200 * time.Millisecond)
	for len(dirs) > 0 && len(out) < 30000 && time.Now().Before(deadline) {
		d := dirs[0]
		dirs = dirs[1:]
		path := filepath.Join(root, d)
		if !straightRoot(path) {
			continue
		}
		entries, _ := os.ReadDir(path)
		for _, e := range entries {
			name := filepath.ToSlash(filepath.Join(d, e.Name()))
			if !projectSource(name) || strings.ContainsAny(name, "\r\n\t") || e.Type()&os.ModeSymlink != 0 {
				continue
			}
			kind := "mention"
			if e.IsDir() {
				dirs = append(dirs, name)
				kind = "directory"
			} else if !e.Type().IsRegular() {
				continue
			}
			out = append(out, ToolReference{Name: name, Kind: kind, Path: name})
			if len(out) >= 30000 {
				break
			}
		}
	}
	return out
}
func inputStamp(root string, r ToolReference) string {
	switch r.Kind {
	case "mention", "directory":
		if !projectSource(r.Name) || r.Name != r.Path {
			return ""
		}
		path := filepath.Join(root, r.Name)
		f, e := os.Lstat(path)
		if e != nil || !straightRoot(filepath.Dir(path)) || f.Mode()&os.ModeSymlink != 0 {
			return ""
		}
		if r.Kind == "directory" && f.IsDir() {
			return identity(path)
		}
		if r.Kind == "mention" && f.Mode().IsRegular() {
			return digest(encode([]any{f.Size(), f.ModTime().UnixNano(), r.Name}))
		}
	case "skill":
		if r.Path == "" {
			return r.Stamp
		}
		fi, err := os.Lstat(r.Path)
		if err != nil || !fi.Mode().IsRegular() || !straightRoot(filepath.Dir(r.Path)) {
			return ""
		}
		if b, e := readNativeFile(r.Path); e == nil {
			return digest(b)
		}
	case "command":
		return r.Stamp
	}
	return ""
}

// A fresh checkout has its own file timestamps. Bind the same relative path
// to that checkout, and require byte-identical project skill definitions.
func (a *session) bindCheckout(refs []ToolReference) error {
	for i, r := range refs {
		switch r.Kind {
		case "mention":
			r.Stamp = inputStamp(a.writeDir(), r)
			if r.Stamp == "" {
				return errors.New("独立工作树未找到引用文件，请核对项目已提交的路径")
			}
		case "skill":
			if r.Scope == "项目" {
				rel, e := filepath.Rel(a.Directory, r.Path)
				if e != nil || !filepath.IsLocal(rel) {
					return refsChanged
				}
				r.Path = filepath.Join(a.writeDir(), rel)
				if inputStamp(a.writeDir(), r) != r.Stamp {
					return refsChanged
				}
			}
		}
		refs[i] = r
	}
	return nil
}
func (a *session) validRefs(refs []ToolReference) bool {
	for _, r := range refs {
		if r.Stamp == "" || inputStamp(a.writeDir(), r) != r.Stamp {
			return false
		}
	}
	return true
}
func (s *Service) validateInput(a *session, c Command, b *Batch) error {
	if len(c.References) == 0 {
		return nil
	}
	if len(c.References) > 12 || b != nil || c.advice || c.EditPath != "" || c.ReadPath != "" || c.Origin != "" || (c.Action != "new" && c.Action != "send" && c.Action != "enqueue") {
		return errors.New("引用仅用于普通发送或排队，请先移除引用再引导")
	}
	if (c.Action == "new") != (a == nil) {
		return refsChanged
	}
	x, ok := s.inputScope(InputQuery{Session: c.Session, ProjectID: c.ProjectID, Agent: c.Agent, Program: c.Program})
	if !ok || x.agent != c.Agent || x.program != c.Program {
		return refsChanged
	}
	commands, skills := 0, 0
	rootKey := identity(x.root)
	for _, r := range c.References {
		if s.inputs.issued[r.ID] != r || r.Stamp == "" || inputStamp(x.root, r) != r.Stamp {
			return refsChanged
		}
		bind := []string{x.project, x.session, rootKey}
		if r.Agent != "" {
			bind = append(bind, x.agent, x.program)
			if r.Agent != x.agent {
				return refsChanged
			}
		}
		id := r.ID
		r.ID = ""
		if digest(encode([]any{bind, r})) != id {
			return refsChanged
		}
		switch r.Kind {
		case "command":
			commands++
		case "skill":
			skills++
		case "mention":
		default:
			return refsChanged
		}
	}
	if commands > 1 || skills > 0 && commands > 0 || skills > 1 && x.agent != "codex" {
		return errors.New("本次请只选择一条指令或一个原生技能")
	}
	if c.Agent == "codex" && commands > 0 && c.References[0].Name == "compact" && strings.TrimSpace(c.Text) != "/compact" {
		return errors.New("压缩上下文请单独发送 /compact，保留草稿供下次使用")
	}
	if commands > 0 && (len(c.Files) > 0 || c.Agent == "codex" && len(c.References) > 1) {
		return errors.New("请单独发送该原生指令")
	}
	return nil
}
func referenceText(text string, refs []ToolReference) string {
	var paths []string
	for _, r := range refs {
		switch r.Kind {
		case "mention":
			paths = append(paths, r.Name)
		case "command", "skill":
			if r.Agent != "codex" {
				if strings.TrimSpace(text) != "/"+r.Name {
					text = strings.TrimSpace("/" + r.Name + " " + text)
				}
			}
		}
	}
	if len(paths) > 0 {
		text += "\n\n引用的工作区相对路径：" + string(encode(paths))
	}
	return text
}
