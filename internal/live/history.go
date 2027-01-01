package live

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"
)

const agentPrefsSchema = `CREATE TABLE agent_preferences(id INTEGER PRIMARY KEY CHECK(id=1),data TEXT NOT NULL);
INSERT INTO agent_preferences VALUES(1,'{}');`

type ProductModels struct {
	ComposerPredictions bool              `json:",omitempty"`
	Efforts             map[string]string `json:",omitempty"`
	SteerOnEnter        bool              `json:",omitempty"`
	Default             string
	DefaultAccess       string `json:",omitempty"`
	Extra               map[string]string
	Disconnected        bool
	Disabled            []string
	Pool                []string
}
type AgentPreferences struct {
	Delivery                   map[string]DeliveryDefaults `json:",omitempty"`
	CodexSync                  map[string]SyncPreference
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
	p.Delivery = saved.Delivery
	p.CodexSync = saved.CodexSync
	for id, profile := range p.Products {
		if !validDefaultAccess(id, profile.DefaultAccess) {
			return errors.New("请核对新会话默认权限设置")
		}
		for m := range profile.Extra {
			if !modelID.MatchString(m) || m == "auto" || id == "opencode" && !strings.Contains(m, "/") || id != "codex" && id != "opencode" {
				return errors.New("请核对补充模型的名称和所属 Agent")
			}
		}
	}
	_, e = s.db.Exec("UPDATE agent_preferences SET data=?", string(encode(p)))
	if e == nil {
		if codex := p.Products["codex"]; !codex.ComposerPredictions || codex.Disconnected {
			for _, a := range s.sessions {
				a.clearPrediction()
			}
		}
		s.releaseFirstTurns()
	}
	return e
}
func validDefaultAccess(product, mode string) bool {
	if mode == "" {
		return true
	}
	return slices.Contains(channelFor(product).permission.defaults, mode)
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

type ImportResult struct{ Imported, Skipped int }

func (s *Service) ImportHistory(project string) (int, error) {
	result, err := s.ImportHistoryReport(project)
	return result.Imported, err
}

func (s *Service) ImportHistoryReport(project string) (ImportResult, error) {
	var result ImportResult
	s.mu.Lock()
	p, e := s.preferences()
	revision := s.projectRevision
	projects := append([]Project(nil), s.projects...)
	s.mu.Unlock()
	if e != nil || !p.Index {
		return result, stale
	}
	dir := os.Getenv("CODEX_HOME")
	if dir == "" {
		home, err := os.UserHomeDir()
		if err != nil {
			return result, err
		}
		dir = filepath.Join(home, ".codex")
	}

	err := filepath.WalkDir(filepath.Join(dir, "sessions"), func(path string, d fs.DirEntry, e error) error {
		if e != nil || d.IsDir() || !d.Type().IsRegular() || !strings.HasSuffix(path, ".jsonl") {
			return nil
		}
		if result.Imported >= 200 {
			return fs.SkipAll
		}
		f, e := os.Open(path)
		if e != nil {
			return nil
		}
		defer f.Close()
		sid, cwd, items, parseErr := readRollout(f)
		for _, pr := range projects {
			if p.Scope != "all" && pr.ID != project || !samePath(cwd, pr.Directory) || !pr.Available {
				continue
			}
			s.mu.Lock()
			defer s.mu.Unlock()
			if s.closed || s.broken || revision != s.projectRevision {
				return unavailable
			}
			for _, a := range s.sessions {
				if sid != "" && a.Thread == sid {
					return nil
				}
			}
			if sid != "" {
				idx, readErr := s.indexed(indexKey("codex", digest([]byte(filepath.Clean(dir))), sid))
				if readErr == nil && (idx.Removed || idx.LocalArchive || idx.SourceArchived) {
					return nil
				}
				if readErr != nil && readErr != sql.ErrNoRows {
					return readErr
				}
			}
			if parseErr != nil || sid == "" || len(items) == 0 {
				result.Skipped++
				return nil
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
			result.Imported++
			break
		}
		return nil
	})
	return result, err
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
