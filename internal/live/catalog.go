package live

import (
	"encoding/json"
	"errors"
	"path/filepath"
	"slices"
	"strings"
)

const catalogSchema = `CREATE TABLE project_display(project_id TEXT PRIMARY KEY REFERENCES live_projects(id),name TEXT NOT NULL,icon TEXT NOT NULL,hidden INTEGER NOT NULL);`

func catalogTitle(value string, limit int) (string, error) {
	v := strings.TrimSpace(value)
	if v == "" || len([]rune(v)) > limit || strings.ContainsAny(v, "\n\r\x00") {
		return "", errors.New("请填写有效的单行名称")
	}
	return v, nil
}
func (s *Service) SetProjectDisplay(id, name, icon string, hidden bool) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return unavailable
	}
	for i, p := range s.projects {
		if id == p.ID {
			return s.updateDisplay(i, name, icon, hidden)
		}
	}
	return stale
}
func (s *Service) updateDisplay(i int, name, icon string, hidden bool) error {
	p := s.projects[i]
	title, e := catalogTitle(name, 100)
	if e != nil {
		return e
	}
	if !projectIcon(icon) {
		return stale
	}
	if _, e = s.db.Exec("INSERT INTO project_display VALUES (?,?,?,?) ON CONFLICT(project_id) DO UPDATE SET name=excluded.name,icon=excluded.icon,hidden=excluded.hidden", p.ID, title, icon, hidden); e != nil {
		return unavailable
	}
	p.Name, p.Icon, p.Hidden = title, icon, hidden
	s.boardCache = boardCache{}
	s.projects[i] = p
	return nil
}

func (s *Service) OrganizeSession(id, action, value string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	a := s.sessions[id]
	if !s.closed && !s.broken && a != nil && action == "remove" {
		return s.removeSynced(a)
	}
	if s.closed || s.broken || a == nil || a.archiving || a.Planner || a.Archived || a.Detached {
		return stale
	}
	switch action {
	case "rename":
		title, e := catalogTitle(value, 100)
		if e != nil {
			return e
		}
		a.Title = title
	case "pin", "unpin":
		if a.ListOrder == 0 {
			a.ListOrder = a.seq
		}
		a.Pinned = action == "pin"
	case "history", "list":
		history := action == "history"
		if history && (a.waiting() || a.ExecutionID != "" || a.shipping() || len(a.Queue) > 0) {
			return errors.New("请先完成当前执行与待处理请求")
		}
		if a.Imported {
			a.Promoted = !history
		} else {
			a.History = history
		}
		if history {
			a.Pinned = false
			a.ListProjectID = ""
		}
	case "move":
		if !slices.ContainsFunc(s.projects, func(p Project) bool { return p.ID == value }) {
			return stale
		}
		if value == a.ProjectID {
			value = ""
		}
		a.ListProjectID = value
		a.History = false
		if a.Imported {
			a.Promoted = true
		}
	default:
		return stale
	}
	return s.commit(a, nil)
}

type CatalogHit struct{ ID, Kind, Excerpt string }

func excerpt(s, q string) string {
	lower := strings.ToLower(s)
	i := strings.Index(lower, q)
	if i < 0 {
		return ""
	}
	// Convert only matching content to rune offsets for mixed CJK / ASCII.
	start := len([]rune(lower[:i]))
	chars := []rune(s)
	return strings.Join(strings.Fields(string(chars[max(0, start-14):min(len(chars), start+len([]rune(q))+30)])), " ")
}

// The search scope is local to the currently loaded profile. Never open files
// referenced by messages and never start an agent to retrieve missing content.
func (s *Service) SearchCatalog(query string) ([]CatalogHit, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return nil, unavailable
	}
	q := strings.ToLower(strings.TrimSpace(query))
	projects := map[string]Project{}
	for _, p := range s.projects {
		projects[p.ID] = p
	}
	hits := map[string]CatalogHit{}
	match := func(id, kind string, fields ...string) {
		if _, ok := hits[id]; ok {
			return
		}
		for _, v := range fields {
			if text := excerpt(v, q); text != "" {
				hits[id] = CatalogHit{id, kind, text}
				return
			}
		}
	}
	for _, id := range s.order {
		a := s.sessions[id]
		if a.Planner || a.Detached || s.projectRemoved(a.ProjectID) {
			continue
		}
		if q == "" {
			hits[id] = CatalogHit{ID: id}
			continue
		}
		p, f := projects[a.ProjectID], projects[a.ListProjectID]
		agent := a.Installation.Agent
		if agent == "" {
			agent = "codex"
		}
		alias := map[string]string{"dsh": "DeepSeek Harness", "agy": "Antigravity", "opencode-acp": "OpenCode ACP"}
		match(id, "会话", a.Title, id, agent, alias[agent], a.Model, a.TaskBranch, a.Workspace, a.Thread)
		match(id, "项目", p.Name, p.Directory, p.Branch, f.Name, f.Directory, a.Directory, filepath.Base(a.Directory))
		for _, d := range a.Decisions {
			for _, question := range d.Questions {
				if !question.IsSecret {
					match(id, "决定", question.Question, d.Answers[question.ID])
				}
			}
		}
		for _, x := range a.Changes {
			match(id, "测试与改动", x.Path, x.TestName, x.Summary, x.Check, x.Output, x.Commit, x.ExecutionID)
			if x.Tests != nil {
				match(id, "分项验证", x.Tests.Note, x.Tests.Related.Output, x.Tests.Baseline.Output)
			}
		}
		delivery := func(r GitReceipt) { match(id, "交付", r.Branch, r.Commit, r.MR, r.Push, r.Note, r.Plan.Target) }
		if a.Ship != nil {
			delivery(*a.Ship)
		}
		for _, r := range a.Deliveries {
			delivery(r)
		}
		for _, m := range a.Items {
			if _, ok := hits[id]; ok {
				break
			}
			if m.Assignment != nil {
				match(id, "问题单", m.Assignment.Sources...)
				match(id, "决定", m.Assignment.Decision)
			}
			match(id, "消息", m.Text, m.ExecutionID)
		}
	}
	if q != "" {
		rows, e := s.db.Query("SELECT data FROM bot_batches")
		if e != nil {
			return nil, unavailable
		}
		defer rows.Close()
		for rows.Next() {
			var raw []byte
			var b Batch
			if rows.Scan(&raw) != nil || json.Unmarshal(raw, &b) != nil {
				return nil, unavailable
			}
			for _, t := range b.Tasks {
				id := t.SessionID
				if id == "" || s.projectRemoved(b.ProjectID) {
					continue
				}
				match(id, "任务", t.Title, t.Question, t.Summary, t.ResultID, b.ID)
				for _, index := range t.Sources {
					if index > 0 && index <= len(b.Sources) {
						match(id, "问题单", b.Sources[index-1])
					}
				}
				match(id, "验收点", t.Checks...)
				if t.Rule != nil {
					match(id, "决定", t.Rule.Answers["rule"])
				}
				for _, v := range b.Integrations {
					if slices.Contains(v.Results, t.ResultID) {
						match(id, "集成验证", v.Note, v.Commit)
					}
				}
			}
		}
		if rows.Err() != nil {
			return nil, unavailable
		}
	}
	out := []CatalogHit{}
	for _, id := range s.order {
		if hit, ok := hits[id]; ok {
			out = append(out, hit)
		}
	}
	return out, nil
}

func projectIcon(icon string) bool {
	return slices.Contains([]string{"orbit", "nova", "copy", "pixel", "slate", "folder"}, icon)
}

// SearchWorkspaceMessages does not copy background transcripts into the webview.
func (s *Service) SearchWorkspaceMessages(project, query string) ([]string, error) {
	q := strings.ToLower(strings.TrimSpace(query))
	matches := []string{}
	if q == "" {
		return matches, nil
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return nil, unavailable
	}
	for _, a := range s.sessions {
		owner := a.ListProjectID
		if owner == "" || s.projectRemoved(owner) {
			owner = a.ProjectID
		}
		if owner != project || a.Archived || a.Detached || a.Planner || s.projectRemoved(a.ProjectID) {
			continue
		}
		for i := range a.Items {
			if strings.Contains(strings.ToLower(a.Items[i].Text), q) {
				matches = append(matches, a.ID)
				break
			}
		}
	}
	return matches, nil
}

// WorkspaceReply reads a single completed answer for an expanded task.
// Bringing the entire source session into the renderer would defeat summaries.
func (s *Service) WorkspaceReply(id, execution string) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	a := s.sessions[id]
	if s.closed || s.broken || a == nil || a.Planner || a.Detached || s.projectRemoved(a.ProjectID) || execution == "" {
		return "", unavailable
	}
	for i := len(a.Items) - 1; i >= 0; i-- {
		m := &a.Items[i]
		if m.ExecutionID == execution && m.Role == "assistant" && m.State == "complete" {
			return m.Text, nil
		}
	}
	return "", unavailable
}
