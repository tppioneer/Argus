package live

import (
	"encoding/json"
	"errors"
	"strings"
)

const botSchema = `
CREATE TABLE project_bots(id TEXT PRIMARY KEY,project TEXT NOT NULL REFERENCES live_projects(id),revision INTEGER NOT NULL,data TEXT NOT NULL);
`

type BotRole struct{ Prompt, MCP string }
type BotExample struct {
	Title, Text, Icon string
	Hidden            bool
}
type ProjectBot struct {
	Limit                        int
	ID, Name, ProjectID, Program string
	Host, Worker                 BotRole
	Examples                     []BotExample
	Revision                     int
}

func (s *Service) botProject(id string) (Project, error) {
	for _, p := range s.projects {
		if p.ID == id {
			_, err := s.bind(p.ID, p.Directory)
			return p, err
		}
	}
	return Project{}, stale
}
func (s *Service) bot(id string) (ProjectBot, error) {
	var b ProjectBot
	var raw []byte
	if s.db.QueryRow("SELECT data FROM project_bots WHERE id=?", id).Scan(&raw) != nil || json.Unmarshal(raw, &b) != nil {
		return b, stale
	}
	return b, nil
}
func (s *Service) ProjectBots() ([]ProjectBot, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return nil, unavailable
	}
	rows, err := s.db.Query("SELECT data FROM project_bots ORDER BY rowid DESC")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []ProjectBot{}
	for rows.Next() {
		var raw []byte
		var b ProjectBot
		if rows.Scan(&raw) != nil || json.Unmarshal(raw, &b) != nil {
			return nil, unavailable
		}
		if b.Limit == 0 {
			b.Limit = 3
		}
		out = append(out, b)
	}
	return out, rows.Err()
}
func (s *Service) SaveBot(input ProjectBot) (ProjectBot, error) {
	if input.Revision == 0 {
		info, err := s.InspectAgent("codex", input.Program, false)
		if err != nil || info.Path == "" || !info.Features.ReadOnly || !info.Features.Text {
			return ProjectBot{}, errors.New("请先在设置中核对 Codex 连接能力")
		}
		input.Program = info.Path
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return ProjectBot{}, unavailable
	}
	b := input
	if input.Revision != 0 {
		current, err := s.bot(input.ID)
		if err != nil || current.Revision != input.Revision {
			return ProjectBot{}, stale
		}
		b = current
		b.Examples = input.Examples
	}
	if _, err := s.botProject(b.ProjectID); err != nil {
		return ProjectBot{}, err
	}
	b.Name = strings.TrimSpace(b.Name)
	if b.Name == "" || len(encode(b)) > 64000 {
		return ProjectBot{}, errors.New("请输入 Bot 名称并精简配置")
	}
	for _, x := range b.Examples {
		if strings.TrimSpace(x.Title) == "" || strings.TrimSpace(x.Text) == "" {
			return ProjectBot{}, errors.New("请填写示例标题和内容")
		}
	}
	if b.Revision == 0 {
		b.ID = uid()
		b.Limit = 3
	}
	b.Revision++
	result, err := s.db.Exec("INSERT INTO project_bots VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,data=excluded.data WHERE project_bots.revision=excluded.revision-1", b.ID, b.ProjectID, b.Revision, string(encode(b)))
	if err != nil {
		return ProjectBot{}, unavailable
	}
	if n, _ := result.RowsAffected(); n != 1 {
		return ProjectBot{}, stale
	}
	return b, nil
}
