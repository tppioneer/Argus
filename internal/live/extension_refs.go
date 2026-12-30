package live

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"time"
)

func nativeInput(root, kind string) bool {
	b, e := readNativeFile(filepath.Join(root, "v2", "TurnStartParams.json"))
	if e != nil {
		return false
	}
	var doc struct {
		Definitions struct {
			UserInput struct {
				OneOf []struct {
					Properties struct {
						Type       struct{ Enum []string }
						Name, Path json.RawMessage
					}
				}
			}
		}
	}
	if json.Unmarshal(b, &doc) != nil {
		return false
	}
	for _, v := range doc.Definitions.UserInput.OneOf {
		p := v.Properties
		if len(p.Type.Enum) == 1 && p.Type.Enum[0] == kind && p.Name != nil && p.Path != nil {
			return true
		}
	}
	return false
}

type ToolReference struct{ ID, Name, Kind, Path string }
type sessionTool struct {
	Name, State string
	Count       int
}

func (s *Service) ReadSessionTools(id string) []sessionTool {
	s.mu.Lock()
	defer s.mu.Unlock()
	if a := s.sessions[id]; a != nil && a.link != nil && !a.restrictedContext() && a.BatchID == "" {
		return append([]sessionTool{}, a.toolStatus...)
	}
	return []sessionTool{}
}
func referenceIdentity(thread, root, kind, name, path string) string {
	stamp := configStamp(path)
	if kind == "mention" {
		if st, e := os.Stat(path); e == nil && st.IsDir() {
			stamp = identity(path)
		}
	}
	if stamp == "" || stamp == "new" || stamp == "unreadable" {
		return ""
	}
	return digest(encode([]string{thread, identity(root), kind, name, physical(path), stamp}))
}
func (s *Service) SuggestReferences(id, trigger, query string) []ToolReference {
	out := []ToolReference{}
	s.mu.Lock()
	a := s.sessions[id]
	if a == nil || a.restrictedContext() || a.BatchID != "" || a.TaskID != "" || a.Installation.Agent != "codex" || a.link == nil || a.Thread == "" || a.Archived || !a.validTree() {
		s.mu.Unlock()
		return out
	}
	l, root, thread, f := a.link, a.writeDir(), a.Thread, a.Installation.Features
	s.mu.Unlock()
	if len(query) > 180 {
		return out
	}
	add := func(kind, name, path string) {
		if len(out) >= 24 || !nativeLabel.MatchString(name) {
			return
		}
		key := referenceIdentity(thread, root, kind, name, path)
		if key == "" {
			return
		}
		out = append(out, ToolReference{key, name, kind, path})
	}
	if trigger == "@" && f.MentionInput {
		prefix, last, _ := strings.Cut(query, "/")
		if i := strings.LastIndex(query, "/"); i >= 0 {
			prefix, last = query[:i+1], query[i+1:]
		} else {
			prefix, last = "", query
		}
		dir := filepath.Join(root, prefix)
		if prefix != "" && !projectSource(strings.TrimSuffix(prefix, "/")) || !straightRoot(dir) {
			return out
		}
		files, e := os.ReadDir(dir)
		if e != nil {
			return out
		}
		for _, file := range files {
			name := prefix + file.Name()
			if projectSource(name) && strings.HasPrefix(strings.ToLower(file.Name()), strings.ToLower(last)) && file.Type()&os.ModeSymlink == 0 && (file.IsDir() || file.Type().IsRegular()) {
				add("mention", name, filepath.Join(root, name))
			}
			if len(out) >= 24 {
				break
			}
		}
	} else if (trigger == "$" || trigger == "/") && f.SkillInput {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		var result struct {
			Data []struct {
				Cwd    string
				Skills []struct {
					Name, Path string
					Enabled    bool
				}
			}
		}
		if !l.query(ctx, "skills/list", object{"cwds": []string{root}, "forceReload": true}, &result) {
			return out
		}
		for _, group := range result.Data {
			if !samePath(group.Cwd, root) {
				continue
			}
			for _, skill := range group.Skills {
				if skill.Enabled && localPath(skill.Path) && strings.Contains(strings.ToLower(skill.Name), strings.ToLower(query)) {
					add("skill", skill.Name, skill.Path)
				}
			}
		}
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if a.link != l || a.Thread != thread || a.writeDir() != root {
		return []ToolReference{}
	}
	if a.candidates == nil || len(a.candidates) > 512 {
		a.candidates = map[string]ToolReference{}
	}
	for _, ref := range out {
		a.candidates[ref.ID] = ref
	}
	return out
}
func (a *session) validRefs(refs []ToolReference) bool {
	for _, r := range refs {
		if a.link == nil || a.candidates[r.ID] != r || r.ID == "" || referenceIdentity(a.Thread, a.writeDir(), r.Kind, r.Name, r.Path) != r.ID {
			return false
		}
	}
	return true
}
