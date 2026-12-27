package live

import (
	"errors"
	"path/filepath"
	"strings"
)

// A review covers a fixed set of workers and one controlled file per turn.
// It permits requesting proposals, not applying diffs or running commands.
type BotEditRequest struct {
	BatchID, Token string
	Revision       int
	Paths          map[string]string
}
type BotEdit struct {
	TaskID, SessionID, ExecutionID, ResultID, Agent, Branch, File, Base, Head, Test string
}
type BotEditScope struct {
	Repository, Token string
	Items             []BotEdit
}

func (s *Service) editScope(c BotEditRequest) (Batch, BotEditScope, error) {
	var scope BotEditScope
	if s.closed || s.broken {
		return Batch{}, scope, unavailable
	}
	b, e := batchFrom(s.db, c.BatchID)
	if e != nil || b.Revision != c.Revision || len(c.Paths) == 0 || b.Authorization == "" || b.State == "paused" {
		return b, scope, stale
	}
	p, e := s.botProject(b.ProjectID)
	if e != nil {
		return b, scope, e
	}
	scope.Repository = p.Directory
	for _, t := range b.Tasks {
		path, ok := c.Paths[t.ID]
		if !ok {
			continue
		}
		a := s.sessions[t.SessionID]
		if a == nil || a.Planner || a.TaskID != t.ID || a.BatchID != b.ID || a.Installation.Agent != t.Agent || a.Program != t.Program || t.State != "analyzed" || onlyAnalysis(t.Agent) || t.ResultID == "" || t.Attempt == "" || !a.validTree() || a.State != "ready" || a.ExecutionID != "" || a.Archived || a.Paused || len(a.Queue) > 0 {
			return b, scope, errors.New("请先恢复原分析会话并核对执行者能力")
		}
		for _, n := range t.Depends {
			if b.Tasks[n-1].State != "verified" && b.Tasks[n-1].State != "scoped" {
				return b, scope, errors.New("请先验证依赖任务")
			}
		}
		x, e := loadChange(a.writeDir(), path, "", "")
		if e != nil {
			return b, scope, e
		}
		head, e := gitAt(a.writeDir(), "rev-parse", "HEAD")
		if e != nil || !objectID.MatchString(head) || a.TaskBranch != t.Branch {
			return b, scope, baselineChanged
		}
		test := strings.Join(languageTests[strings.ToLower(filepath.Ext(x.Path))], " ")
		scope.Items = append(scope.Items, BotEdit{t.ID, t.SessionID, t.ExecutionID, t.ResultID, t.Agent, t.Branch, x.Path, x.Base, head, test})
	}
	if len(scope.Items) != len(c.Paths) {
		return b, scope, stale
	}
	scope.Token = digest(encode([]any{b.BotID, b.ProjectID, b.ID, b.Version, b.Revision, b.Authorization, scope, "verify"}))
	return b, scope, nil
}
func (s *Service) PreviewBotChanges(c BotEditRequest) (BotEditScope, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	_, scope, e := s.editScope(c)
	return scope, e
}
func (s *Service) AuthorizeBotChanges(c BotEditRequest) ([]string, error) {
	s.mu.Lock()
	b, scope, e := s.editScope(c)
	if e != nil || scope.Token != c.Token || scope.Token == "" {
		s.mu.Unlock()
		return nil, baselineChanged
	}
	bot, e := s.bot(b.BotID)
	if e != nil {
		s.mu.Unlock()
		return nil, e
	}
	active, e := s.batchesLocked()
	if e != nil {
		s.mu.Unlock()
		return nil, e
	}
	used := 0
	for _, batch := range active {
		if batch.BotID == bot.ID {
			for _, t := range batch.Tasks {
				if inUse(s.sessions[t.SessionID]) {
					used++
				}
			}
		}
	}
	limit := bot.Limit
	if limit < 1 {
		limit = 3
	}
	if used+len(scope.Items) > limit {
		s.mu.Unlock()
		return nil, errors.New("可用执行名额不足，请分批确认")
	}
	var commands []Command
	for _, item := range scope.Items {
		for i := range b.Tasks {
			t := &b.Tasks[i]
			if t.ID != item.TaskID {
				continue
			}
			grant := item
			t.Grant = &grant
			t.Mode = "verify"
			b.grantTask(t, []string{t.ID}, "change", scope.Token)
			commands = append(commands, Command{ID: uid(), Action: "send", Program: t.Program, Agent: t.Agent, Session: t.SessionID, ProjectID: b.ProjectID, Directory: scope.Repository, EditPath: item.File, Text: "继续原任务「" + t.Title + "」，只为所选文件生成修改方案，等待差异与测试批准。"})
		}
	}
	e = s.saveBatch(&b)
	s.mu.Unlock()
	if e != nil {
		return nil, e
	}
	notes := []string{}
	for _, cmd := range commands {
		if _, err := s.Dispatch(cmd); err != nil {
			notes = append(notes, cmd.EditPath+" · "+err.Error())
		}
	}
	return notes, nil
}
