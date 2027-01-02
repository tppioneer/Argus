package live

import (
	"context"
	"database/sql"
	"errors"
	"io"
	"net/url"
	"os"
	"path/filepath"
)

type openGroupSession struct {
	ID, ProjectID, ParentID, Directory string
	Metadata                           struct{ ArgusBot, ArgusMember string }
	Time                               struct{ Archived int64 }
}

func (t openGroupSession) matches(g botGroup, project, dir, parent, member string) bool {
	return t.ID != "" && t.ProjectID == project && t.ParentID == parent && samePath(t.Directory, dir) && t.Metadata.ArgusBot == g.marker() && t.Metadata.ArgusMember == member && t.Time.Archived == 0
}

func (h *groupServer) verify(g botGroup, id, project, dir, parent, member string) bool {
	var t openGroupSession
	return id != "" && h.call("/session/"+url.PathEscape(id), dir, nil, &t) && t.ID == id && t.matches(g, project, dir, parent, member)
}

// Mark an outstanding create before POST. On restart reconcile by the exact
// marker and repository, never create another parent on an uncertain receipt.
func (s *Service) openParent(h *groupServer, g *botGroup, repo, project string) bool {
	var t openGroupSession
	switch s.findGroup(g) {
	case sql.ErrNoRows:
		if _, e := s.db.Exec("INSERT INTO bot_native_containers VALUES(?,?,?,?,?,?)", g.bot, g.agent, g.scope, g.kind, "", g.name); e != nil {
			return false
		}
		if !h.call("/session", repo, object{"title": g.name, "metadata": object{"argusBot": g.marker()}}, &t) || !t.matches(*g, project, repo, "", "") {
			return false
		}
	case nil:
		if g.id != "" {
			return h.verify(*g, g.id, project, repo, "", "")
		}
		var list []openGroupSession
		if !h.call("/session", repo, nil, &list) {
			return false
		}
		for _, r := range list {
			if r.matches(*g, project, repo, "", "") {
				if t.ID != "" {
					return false
				}
				t = r
			}
		}
	default:
		return false
	}
	if !h.verify(*g, t.ID, project, repo, "", "") {
		return false
	}
	res, e := s.db.Exec("UPDATE bot_native_containers SET native_id=? WHERE bot=? AND agent=? AND scope=? AND native_id=''", t.ID, g.bot, g.agent, g.scope)
	if e != nil {
		return false
	}
	n, _ := res.RowsAffected()
	g.id = t.ID
	return n == 1
}

var errGroupChild = errors.New("OpenCode 子会话归属待核对，本次没有发送任务")

// OpenCode 1.19.6 assigns directories outside Git to "global", which
// cannot host a native Bot parent. A .git file also counts (worktrees).
// On any uncertainty retain the native project check.
func outsideGitProject(dir string) bool {
	if !filepath.IsAbs(dir) {
		return false
	}
	dir, e := filepath.EvalSymlinks(dir)
	if e != nil {
		return false
	}
	for {
		marker := filepath.Join(dir, ".git")
		info, err := os.Lstat(marker)
		if err == nil {
			// A reserved but empty .git directory has no native project.
			// Continue walking in case a parent is a real repository.
			if !info.IsDir() {
				return false
			}
			f, e := os.Open(marker)
			if e != nil {
				return false
			}
			_, e = f.Readdirnames(1)
			f.Close()
			if e != io.EOF {
				return false
			}
		} else if !os.IsNotExist(err) {
			return false
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			return true
		}
		dir = parent
	}
}

func (s *Service) prepareOpenGroup(ctx context.Context, a *session) (string, error) {
	s.mu.Lock()
	snap := a.Session
	s.mu.Unlock()
	uncertain := snap.Thread == "" && snap.GroupContainer != ""
	fallback := func() (string, error) {
		if uncertain {
			return "", errGroupChild
		}
		return snap.Thread, nil
	}
	if snap.Thread != "" || !snap.GroupEnabled || snap.BotOwner == "" || snap.Version != "1.19.6" || s.connection != nil {
		return fallback()
	}
	if !uncertain && outsideGitProject(snap.Directory) {
		return fallback()
	}
	data, e := openCodeData()
	if e != nil {
		return fallback()
	}
	s.groupMu.Lock()
	defer s.groupMu.Unlock()
	bot, e := s.bot(snap.BotOwner)
	if e != nil || !bot.NativeGroup {
		return fallback()
	}
	space := digest(encode([]string{"opencode", data}))
	dir := (&session{Session: snap}).writeDir()
	var child string

	err := withGroupServer(ctx, snap, func(h *groupServer) error {
		var repo, tree struct{ ID string }
		if !h.call("/project/current", snap.Directory, nil, &repo) || repo.ID == "" || repo.ID == "global" || !h.call("/project/current", dir, nil, &tree) || tree.ID != repo.ID {
			return stale
		}
		g := botGroup{bot: bot.ID, agent: "opencode", kind: "parent", scope: digest(encode([]string{space, repo.ID, identity(snap.Directory)})), name: "Argus Bot · " + bot.Name}
		if !s.openParent(h, &g, snap.Directory, repo.ID) {
			return stale
		}
		marker := digest(encode([]string{g.marker(), snap.ID}))
		var t openGroupSession
		if uncertain {
			if snap.GroupContainer != g.id || snap.GroupScope != g.scope {
				return stale
			}
			var list []openGroupSession
			if !h.call("/session/"+url.PathEscape(g.id)+"/children", snap.Directory, nil, &list) {
				return stale
			}
			for _, r := range list {
				if r.matches(g, repo.ID, dir, g.id, marker) {
					if t.ID != "" {
						return stale
					}
					t = r
				}
			}
		} else {
			s.mu.Lock()
			if s.closed || s.broken || a.ExecutionID != snap.ExecutionID || a.Thread != "" {
				s.mu.Unlock()
				return stale
			}
			a.GroupScope, a.GroupContainer, a.GroupState = g.scope, g.id, "pending"
			uncertain = true
			e := s.commit(a, nil)
			s.mu.Unlock()
			if e != nil {
				return e
			}
			if !h.call("/session", dir, object{"parentID": g.id, "title": snap.Title, "metadata": object{"argusBot": g.marker(), "argusMember": marker}}, &t) || !t.matches(g, repo.ID, dir, g.id, marker) {
				return stale
			}
		}
		if !h.verify(g, t.ID, repo.ID, dir, g.id, marker) {
			return stale
		}
		child = t.ID
		return nil
	})
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken || a.ExecutionID != snap.ExecutionID || a.Thread != "" || ctx.Err() != nil {
		return "", stale
	}
	if err != nil {
		a.GroupState = "pending"
		return fallback()
	}
	a.Thread, a.GroupState, a.RenameSpace = child, "parent", space
	return child, s.commit(a, nil)
}
