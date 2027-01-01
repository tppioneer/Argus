package live

import (
	"context"
	"errors"
	"time"
)

type GroupPreview struct{ Token, Thread, Name string }

var errGroupSource = errors.New("仅可整理当前账号内未归属项目的空闲 Codex 子会话，请核对原线程和工作区")
var errGroupReceipt = errors.New("未确认整理结果，请在 Codex 中核对原线程")

func (s *Service) PreviewBotGrouping(bot string, revision int, id string) (GroupPreview, error) {
	return s.organizeThread(bot, revision, id, "")
}
func (s *Service) ApplyBotGrouping(bot string, revision int, id, token string) error {
	if token == "" {
		return stale
	}
	_, err := s.organizeThread(bot, revision, id, token)
	return err
}

func unassigned(call codexRPC, a Session, cwd string) bool {
	var r struct{ Thread codexRecord }
	if !call("read", "thread/read", object{"threadId": a.Thread, "includeTurns": false}, &r) {
		return false
	}
	t := r.Thread
	return t.ID == a.Thread && samePath(t.Cwd, cwd) && t.ProjectID == "" && t.ParentThreadID == "" && t.ModelProvider == a.Provider && t.Status.Type != "active" && !(&session{Session: a}).isArchivedRollout(t.Path)
}

// A preview authorizes one member only. Re-read both account and native
// membership on confirmation. Never infer ownership from a title or a path.
func (s *Service) organizeThread(bot string, revision int, id, token string) (preview GroupPreview, err error) {
	s.mu.Lock()
	a := s.sessions[id]
	if s.closed || s.broken || a == nil || a.BotOwner != bot || bot == "" || a.TaskID == "" || a.Planner || a.Imported || a.GroupContainer != "" || a.GroupState != "local" || a.Archived || a.Cleaned || a.Removed || a.archiving || a.checking || a.waiting() || a.ExecutionID != "" || len(a.Queue) != 0 || a.Thread == "" || a.Profile == "" || a.Installation.Agent != "codex" || a.State != "ready" && a.State != "offline" || s.catalog == nil {
		s.mu.Unlock()
		return preview, errGroupSource
	}
	b, e := s.bot(bot)
	if e != nil || b.Revision != revision || !b.NativeGroup {
		s.mu.Unlock()
		return preview, stale
	}
	copy, seq, cwd := a.Session, a.seq, a.writeDir()
	a.checking = true
	s.mu.Unlock()
	defer func() { s.mu.Lock(); a.checking = false; s.mu.Unlock() }()
	snapshot := &session{Session: copy}
	info := s.catalog.Inspect("codex", copy.Program, false)
	if !info.Features.MoveProject || !info.Usable() || !snapshot.validTree() {
		return preview, errGroupSource
	}
	ctx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
	defer cancel()
	err = withCodexHistory(ctx, info, Project{Directory: cwd}, func(call codexRPC, ns, profile string) error {
		if profile != copy.Profile {
			return errGroupSource
		}
		found := false
		e := walkCodex(call, info, []Project{{Directory: cwd}}, ns, profile, nil, func(r nativeRow, issue string) bool {
			if r.thread != copy.Thread {
				return true
			}
			found = issue == "" && r.sourceID == "" && r.provider == copy.Provider
			return false
		})
		if e != nil || !found || !unassigned(call, copy, cwd) {
			return errGroupSource
		}
		g, req := s.codexGroupRequest(copy)
		if req.method == "" {
			return stale
		}
		var reply codexGroupReply
		if req.method == "project/read" && (!call("group", req.method, req.params, &reply) || !s.confirmCodexGroup(&g, reply)) {
			return errGroupSource
		}
		preview = GroupPreview{Thread: copy.Thread, Name: g.name, Token: digest(encode([]any{bot, revision, id, seq, profile, copy.Thread, cwd, g.id, g.name}))}
		if token == "" {
			return nil
		}
		if token != preview.Token {
			return stale
		}
		if req.method == "project/create" && (!call("group", req.method, req.params, &reply) || !s.confirmCodexGroup(&g, reply)) {
			return errGroupReceipt
		}
		s.mu.Lock()
		current, e := s.bot(bot)
		ok := e == nil && current.Revision == revision && !s.closed && !s.broken && a.seq == seq && a.ExecutionID == ""
		s.mu.Unlock()
		if !ok || !snapshot.validTree() || !unassigned(call, copy, cwd) {
			return errGroupSource
		}
		var receipt struct{ Thread codexRecord }
		confirmed := call("organize", "thread/metadata/update", object{"threadId": copy.Thread, "projectId": g.id}, &receipt) && receipt.Thread.ID == copy.Thread && receipt.Thread.ProjectID == g.id && samePath(receipt.Thread.Cwd, cwd)
		s.mu.Lock()
		defer s.mu.Unlock()
		if s.closed || s.broken || a.Thread != copy.Thread {
			return errGroupReceipt
		}
		a.GroupScope, a.GroupContainer, a.GroupState = profile, g.id, "pending"
		if confirmed {
			a.GroupState = "project"
		}
		if e = s.commit(a, nil); e != nil {
			return e
		}
		if !confirmed {
			return errGroupReceipt
		}
		return nil
	})
	return
}
