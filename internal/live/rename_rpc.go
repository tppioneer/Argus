package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"os"
	"os/exec"
	"time"
)

func (r renameTarget) renameCodex(ctx context.Context, info agent.Installation, title string) RenameReceipt {
	outcome := renameUnavailable
	_ = withCodexHistory(ctx, info, Project{Directory: r.Directory}, func(call codexRPC, space, profile string) error {
		if profile != r.Profile || r.Namespace != "" && space != r.Namespace {
			return stale
		}
		read := func(id string) (codexRecord, bool) {
			var data struct{ Thread codexRecord }
			ok := call(id, "thread/read", object{"threadId": r.Thread, "includeTurns": false}, &data)
			x := data.Thread
			check := session{Session: Session{Thread: r.Thread}}
			return x, ok && x.ID == r.Thread && x.ParentThreadID == "" && samePath(x.Cwd, r.Directory) &&
				(r.Origin == "" || x.ProjectID == r.Origin) && (r.Provider == "" || x.ModelProvider == r.Provider) &&
				x.Status.Type != "active" && !check.isArchivedRollout(x.Path)
		}
		before, ok := read("before")
		if !ok {
			return stale
		}
		if before.Name == title {
			outcome = renameConfirmed
			return nil
		}
		outcome = renameUnknown
		var ack object
		accepted := call("rename", "thread/name/set", object{"threadId": r.Thread, "name": title}, &ack)
		after, ok := read("after")
		if ok && after.Name == title && after.Path == before.Path {
			outcome = renameConfirmed
		} else if ok && !accepted {
			outcome.Message = "Codex 未接受改名，请检查 CLI 版本及原会话状态"
		}
		return nil
	})
	return outcome
}

func (s *Service) renameZCode(ctx context.Context, r renameTarget, title string) RenameReceipt {
	if !zLayout(r.Program) {
		return renameUnavailable
	}
	root, e := os.MkdirTemp("", "argus-title-")
	if e != nil {
		return renameUnavailable
	}
	defer os.RemoveAll(root)
	var cmd *exec.Cmd
	var profile zDesktop
	desktop := zDesktopLayout(r.Program)
	key := r.Namespace + "/" + r.Thread
	if _, busy := zThreadOwners.LoadOrStore(key, true); busy {
		return RenameReceipt{Message: string(errZLocal)}
	}
	defer zThreadOwners.Delete(key)
	if desktop {
		profile, e = zDesktopProfile(r.Program)
		if e != nil || profile.space() != r.Namespace {
			return renameUnavailable
		}
		cmd = profile.command(ctx, root, "")
	} else {
		var space string
		cmd, space, e = linkedZ(ctx, r.Program, root)
		if e != nil || space != r.Namespace {
			return renameUnavailable
		}
	}
	c, e := startACP(cmd)
	if e != nil {
		return renameUnavailable
	}
	defer closeZDesktop(c)
	z := zPeer{pipe: c}
	workspace := object{"workspacePath": r.Directory, "workspaceKey": digest([]byte(r.Directory))}
	read := func() (string, bool) {
		var page struct {
			Sessions []struct {
				SessionID, Title, SessionKind, Status string
				Archived                              bool
				Workspace                             struct{ WorkspacePath string }
			}
		}
		if z.call("session/list", object{"workspace": workspace, "sessionIds": []string{r.Thread}, "limit": 10000}, &page) != nil {
			return "", false
		}
		for _, row := range page.Sessions {
			if row.SessionID == r.Thread && samePath(row.Workspace.WorkspacePath, r.Directory) && row.SessionKind == "interactive" && !row.Archived && row.Status == "idle" {
				return row.Title, true
			}
		}
		return "", false
	}
	old, ok := read()
	if !ok {
		return renameUnavailable
	}
	if old == title {
		return renameConfirmed
	}
	if desktop {
		if err := s.checkZ(ctx, profile, "同步标题前", r.Thread, r.Directory, c.proc.Process.Pid, nil); err != nil {
			return RenameReceipt{Message: err.Error()}
		}
	}
	id := uid()
	var ack struct{ CommandID, Status string }
	err := z.call("v4/command", object{"commandId": id, "clientId": "argus", "sessionId": r.Thread, "workspace": workspace, "type": "renameSession", "payload": object{"title": title}, "issuedAt": time.Now().UnixMilli()}, &ack)
	if err != nil || ack.CommandID != id {
		return renameUnknown
	}
	if ack.Status != "accepted" {
		return RenameReceipt{Message: "ZCode 未接受改名，请检查版本及会话状态"}
	}
	for _, delay := range []time.Duration{0, 150 * time.Millisecond, 400 * time.Millisecond, 800 * time.Millisecond} {
		select {
		case <-ctx.Done():
			return renameUnknown
		case <-time.After(delay):
		}
		if saved, ok := read(); ok && saved == title {
			return renameConfirmed
		}
	}
	return renameUnknown
}
