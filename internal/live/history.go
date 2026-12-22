package live

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"io/fs"
	"os"

	"path/filepath"
	"strings"
	"time"
)

const agentPrefsSchema = `CREATE TABLE agent_preferences(id INTEGER PRIMARY KEY CHECK(id=1),data TEXT NOT NULL);
INSERT INTO agent_preferences VALUES(1,'{}');`

type ProductModels struct {
	Default      string
	Extra        map[string]string
	Disconnected bool
	Disabled     []string
	Pool         []string
}
type AgentPreferences struct {
	Cursors                    map[string]int
	DefaultAgent, ModelMode    string
	Products                   map[string]ProductModels
	Web, Markdown, DisplayName string
	ExpandHistory              bool
	OpenModel, Scope           string
	Index                      bool
}

func (s *Service) preferences() (AgentPreferences, error) {
	var p AgentPreferences
	var b []byte
	if s.closed || s.broken || s.db.QueryRow("SELECT data FROM agent_preferences").Scan(&b) != nil {
		return p, unavailable
	}
	return p, json.Unmarshal(b, &p)
}
func (s *Service) Preferences() (AgentPreferences, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.preferences()
}
func (s *Service) SavePreferences(p AgentPreferences) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return unavailable
	}
	if p.OpenModel != "" && (!modelID.MatchString(p.OpenModel) || !strings.Contains(p.OpenModel, "/")) {
		return errors.New("模型格式为 provider/model")
	}
	saved, e := s.preferences()
	if e != nil {
		return e
	}
	// Never overwrite rotations made while the settings dialog was open.
	p.Cursors = saved.Cursors
	for id, profile := range p.Products {
		for m := range profile.Extra {
			if !modelID.MatchString(m) || m == "auto" || id == "opencode" && !strings.Contains(m, "/") || id != "codex" && id != "opencode" {
				return errors.New("请核对补充模型的名称和所属 Agent")
			}
		}
	}
	_, e = s.db.Exec("UPDATE agent_preferences SET data=?", string(encode(p)))
	if e == nil {
		s.releaseFirstTurns()
	}
	return e
}
func (s *Service) LoginState(path string) string {
	i, e := s.InspectAgent("codex", path, false)
	if e != nil || i.Version == "" {
		return "请检查安装"
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	cmd := agentCommand(ctx, i.Path, "login", "status")
	prepare(cmd)
	b, err := cmd.CombinedOutput()
	text := strings.ToLower(string(b))
	if strings.Contains(text, "not logged") {
		return "未登录"
	}
	if err == nil && strings.Contains(text, "logged in") {
		return "已登录"
	}
	return "登录状态待核对"
}
func (s *Service) ImportHistory(project string) (int, error) {
	s.mu.Lock()
	p, e := s.preferences()
	projects := append([]Project(nil), s.projects...)
	s.mu.Unlock()
	if e != nil || !p.Index {
		return 0, stale
	}
	dir := os.Getenv("CODEX_HOME")
	if dir == "" {
		home, err := os.UserHomeDir()
		if err != nil {
			return 0, err
		}
		dir = filepath.Join(home, ".codex")
	}
	count := 0
	err := filepath.WalkDir(filepath.Join(dir, "sessions"), func(path string, d fs.DirEntry, e error) error {
		if e != nil || d.IsDir() || !d.Type().IsRegular() || !strings.HasSuffix(path, ".jsonl") {
			return nil
		}
		if count >= 200 {
			return fs.SkipAll
		}
		f, e := os.Open(path)
		if e != nil {
			return nil
		}
		defer f.Close()
		input := bufio.NewScanner(f)
		input.Buffer(nil, 4<<20)
		var sid, cwd string
		var items []Item
		for input.Scan() {
			var event struct {
				Type    string
				Payload struct{ ID, Cwd, Type, Message string }
			}
			if json.Unmarshal(input.Bytes(), &event) != nil {
				continue
			}
			data := event.Payload
			if event.Type == "session_meta" {
				sid = data.ID
				cwd = data.Cwd
			}
			if event.Type == "event_msg" && (data.Type == "user_message" || data.Type == "agent_message") && data.Message != "" {
				role := "user"
				if data.Type == "agent_message" {
					role = "assistant"
				}
				items = append(items, Item{ID: uid(), Role: role, State: "complete", Text: data.Message})
			}
		}
		if input.Err() != nil || sid == "" || len(items) == 0 {
			return nil
		}
		for _, pr := range projects {
			if p.Scope != "all" && pr.ID != project || !samePath(cwd, pr.Directory) || !pr.Available {
				continue
			}
			s.mu.Lock()
			defer s.mu.Unlock()
			if s.closed || s.broken {
				return unavailable
			}
			for _, a := range s.sessions {
				if a.Thread == sid {
					return nil
				}
			}
			a := newSession()
			title := []rune(items[0].Text)
			a.Session = Session{ID: uid(), Directory: pr.Directory, Title: string(title[:min(len(title), 32)]), Thread: sid, Profile: "local-index", ProjectID: pr.ID, Imported: true, Promoted: p.ExpandHistory, State: "offline", Notice: "本地导入 · 只读副本"}
			for _, it := range items {
				a.put(it)
			}
			if e = s.commit(a, nil); e != nil {
				return e
			}
			s.sessions[a.ID] = a
			s.order = append(s.order, a.ID)
			count++
			break
		}
		return nil
	})
	return count, err
}
func (s *Service) PinHistory(id string, show bool) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	a := s.sessions[id]
	if s.closed || s.broken || a == nil || !a.Imported {
		return stale
	}
	if !show {
		a.Pinned = false
		a.ListProjectID = ""
	}
	a.Promoted = show
	return s.commit(a, nil)
}
