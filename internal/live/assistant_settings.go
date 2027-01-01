package live

import (
	"database/sql"
	"encoding/json"
	"errors"
	"slices"
	"time"

	"argus.local/desktop/internal/agent"
)

// Analysis never owns a bot, a worktree or a user's native thread.
const assistantSchema = `
CREATE TABLE project_assistants(project TEXT PRIMARY KEY REFERENCES live_projects(id), data TEXT NOT NULL);
CREATE TABLE assistant_reviews(project TEXT NOT NULL, session TEXT NOT NULL, evidence TEXT NOT NULL, suggestion TEXT NOT NULL, later INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(project,session));
CREATE TABLE assistant_actions(command TEXT PRIMARY KEY, project TEXT NOT NULL, session TEXT NOT NULL, evidence TEXT NOT NULL, execution TEXT UNIQUE, UNIQUE(project,session,evidence));
CREATE TABLE assistant_activity(seq INTEGER PRIMARY KEY, project TEXT NOT NULL, id TEXT NOT NULL UNIQUE, data TEXT NOT NULL);
CREATE INDEX assistant_recent ON assistant_activity(project,seq);
`

type AssistantConfig struct {
	IncludeSynced               bool
	ContextVersion              int
	Enabled                     bool
	Agent, Program, Model, Mode string
	Revision                    int64
}

// The pre-PA-12 repository and excerpt flags never grant interactive access.
func (c AssistantConfig) contextEnabled() bool { return c.Enabled && c.ContextVersion == 1 }

type AssistantOption struct {
	Agent, Program string
	Models         []string
}

func (s *Service) ProjectAssistantOptions() ([]AssistantOption, error) {
	if s.catalog == nil {
		return nil, unavailable
	}
	hosts := s.catalog.Preferred(func(id string) bool { return channelFor(id).bot.controller != nil })
	options := []AssistantOption{}
	for _, h := range hosts {
		if !assistantHost(h) {
			continue
		}
		models, e := s.BotModelChoices(h.Agent, h.Path)
		if e == nil && len(models) > 0 {
			options = append(options, AssistantOption{h.Agent, h.Path, models})
		}
	}
	return options, nil
}

func assistantHost(h agent.Installation) bool {
	return h.Usable() && h.Features.Text && h.Features.ReadOnly && h.Features.WorkerTools && controllerSupported(h.Agent, h.Version)
}

func (s *Service) loadAssistants() error {
	s.helpers = map[string]*projectHelper{}
	rows, e := s.db.Query("SELECT project,data FROM project_assistants")
	if e != nil {
		return e
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var b []byte
		var c AssistantConfig
		if rows.Scan(&id, &b) != nil || json.Unmarshal(b, &c) != nil {
			return unavailable
		}
		s.helpers[id] = &projectHelper{config: c}
	}
	return rows.Err()
}

func (s *Service) helperConfig(id string) AssistantConfig {
	if h := s.helpers[id]; h != nil {
		return h.config
	}
	return AssistantConfig{Mode: "assist"}
}

func (s *Service) ProjectAssistantSettings(id string) (AssistantConfig, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken || s.projectRemoved(id) {
		return AssistantConfig{}, unavailable
	}
	return s.helperConfig(id), nil
}

var missingAssistant = errors.New("项目助手暂停，请核对所选 Agent、模型与登录状态。不会自动切换模型")

func (s *Service) checkAssistant(c AssistantConfig) error {
	if c.Mode != "assist" && c.Mode != "demand" {
		return stale
	}
	if !c.Enabled {
		return nil
	}
	if c.Agent == "" || c.Program == "" || !validBotModel(c.Model) {
		return missingAssistant
	}
	h, e := s.InspectAgent(c.Agent, c.Program, false)
	if e != nil || !assistantHost(h) || !sameHostProgram(h.Path, c.Program) || h.Agent != c.Agent {
		return missingAssistant
	}
	choices, e := s.BotModelChoices(c.Agent, c.Program)
	if e != nil || !slices.Contains(choices, c.Model) {
		return missingAssistant
	}
	return nil
}

func (s *Service) SaveProjectWithAssistant(id, token, name, icon string, c AssistantConfig) (string, error) {
	if !c.Enabled {
		c.ContextVersion = 0
		c.IncludeSynced = false
	} else if !c.contextEnabled() {
		return "", errors.New("请先确认只读项目助手的访问范围")
	}
	if err := s.checkAssistant(c); err != nil {
		return "", err
	}
	return s.editProject(id, token, name, icon, &c)
}

func saveHelper(tx *sql.Tx, id string, c AssistantConfig) error {
	if _, e := tx.Exec("DELETE FROM assistant_activity WHERE project=? AND id LIKE 'pending/%'", id); e != nil {
		return e
	}
	if !c.Enabled {
		c.ContextVersion = 0
		c.IncludeSynced = false
		if _, err := tx.Exec("DELETE FROM assistant_activity WHERE project=? AND (id LIKE 'pin/%' OR id LIKE 'overlap/%')", id); err != nil {
			return err
		}
	}
	_, e := tx.Exec("INSERT OR REPLACE INTO project_assistants(project,data) VALUES(?,?)", id, string(encode(c)))
	return e
}

func (s *Service) SetAssistantMode(id, mode string, revision int64) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken || s.projectRemoved(id) {
		return unavailable
	}
	c := s.helperConfig(id)
	if !c.contextEnabled() || c.Revision != revision || mode != "assist" && mode != "demand" {
		return stale
	}
	if c.Mode == mode {
		return nil
	}
	c.Mode = mode
	c.Revision++
	tx, e := s.db.Begin()
	if e != nil {
		return e
	}
	defer tx.Rollback()
	if saveHelper(tx, id, c) != nil || tx.Commit() != nil {
		return unavailable
	}
	s.replaceHelper(id, c)
	return nil
}

func (s *Service) replaceHelper(id string, c AssistantConfig) {
	if old := s.helpers[id]; old != nil {
		old.stop(s)
	}
	h := &projectHelper{config: c}
	s.helpers[id] = h
	s.helperChanged(id)
	if c.contextEnabled() && c.Mode == "assist" {
		s.scheduleOverlap(id, h, time.Second)
	}
}
