package live

import (
	"context"
	"errors"
	"time"
)

type RenamePreview struct{ Agent, Reason, Token string }
type RenameReceipt struct {
	Confirmed bool
	Message   string
}

// The renderer never supplies the program, account, working directory or thread.
type renameTarget struct {
	Agent, Program, Namespace, Profile, Thread, Project, Directory, Origin, Provider string
}

func (r renameTarget) key() string { return indexKey(r.Agent, r.Namespace, r.Thread) }

func (s *Service) PreviewRename(id string, indexed bool) RenamePreview {
	s.mu.Lock()
	defer s.mu.Unlock()
	p, _ := s.renameTarget(id, indexed)
	return p
}
func (s *Service) renameTarget(id string, indexed bool) (RenamePreview, renameTarget) {
	var r renameTarget
	var current string
	reason := "当前会话未绑定可核对的原生线程"
	if s.closed || s.broken {
		return RenamePreview{Reason: "本地服务暂不可用"}, r
	}
	if indexed {
		v, e := s.indexed(id)
		if e != nil || v.Removed || v.SourceArchived || v.LocalArchive {
			return RenamePreview{Reason: reason}, r
		}
		r = renameTarget{Agent: v.Agent, Program: v.Program, Namespace: v.Namespace, Profile: v.Profile, Thread: v.Thread, Project: v.Project, Origin: v.OriginID}
		if r.key() != id {
			return RenamePreview{Reason: reason}, r
		}
		for _, p := range s.projects {
			if p.ID == v.Project {
				r.Directory = p.Directory
			}
		}
		current = v.Alias
		if current == "" {
			current = v.Title
		}
	} else {
		a := s.sessions[id]
		if a == nil || a.Removed || a.Detached || a.Archived || a.Planner {
			return RenamePreview{Reason: reason}, r
		}
		current = a.Title
		r = renameTarget{Agent: a.Installation.Agent, Program: a.Program, Namespace: a.Namespace, Profile: a.Profile, Thread: a.Thread, Project: a.ProjectID, Directory: a.Directory, Origin: a.CodexProject, Provider: a.Provider}
		if nativeProduct(r.Agent) == "opencode" && r.Namespace == "" && !a.Imported {
			r.Namespace = a.RenameSpace
			r.Profile = r.Namespace
		}
		switch {
		case a.Isolated || a.Workspace != "" || a.TaskID != "" || a.WorkerAccess != "" || a.BatchID != "":
			return RenamePreview{Reason: "独立工作区或任务会话不回写原端"}, r
		case a.NativeState != "" && a.NativeState != "available" || a.SourceArchived:
			return RenamePreview{Reason: "原会话暂不可用"}, r
		case a.checking || a.archiveBlock() != "":
			return RenamePreview{Reason: "请等待会话空闲后再同步"}, r
		case a.Imported && a.Namespace == "":
			return RenamePreview{Reason: reason}, r
		}
	}
	p := RenamePreview{Agent: nativeProduct(r.Agent)}
	if channelFor(r.Agent).rename == nil {
		p.Reason = "此 Agent 暂不支持同步名称"
		if channelFor(r.Agent).link.command != nil {
			p.Reason = "当前 ACP 通道未提供原生改名接口"
		}
		return p, r
	}
	prefs, err := s.preferences()
	_, bindErr := s.bind(r.Project, r.Directory)
	switch {
	case r.Thread == "" || r.Profile == "" || r.Profile == "local-index" || r.Namespace == "" && p.Agent != "codex" || p.Agent != "codex" && r.Profile != r.Namespace:
		p.Reason = reason
	case err != nil || prefs.Products[p.Agent].Disconnected || !regularProgram(r.Program):
		p.Reason = "原安装未接入或暂不可用"
	case bindErr != nil || s.projectRemoved(r.Project):
		p.Reason = "原项目目录暂不可用"
	case s.renaming[r.key()]:
		p.Reason = "正在同步此会话的名称"
	default:
		p.Token = digest(encode([]any{id, indexed, current, r}))
	}
	return p, r
}

// The local name is durable even if the remote call times out. A transport
// acknowledgement alone is never a confirmation of the native title.
func (s *Service) RenameSession(id string, indexed bool, title, token string) (RenameReceipt, error) {
	title, err := catalogTitle(title, 100)
	if err != nil {
		return RenameReceipt{}, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	p, r := s.renameTarget(id, indexed)
	if token == "" || p.Token != token {
		return RenameReceipt{}, errors.New("改名范围已变化，请重新打开并核对")
	}
	if indexed {
		err = s.organizeIndex(id, "rename", title)
	} else {
		a := s.sessions[id]
		a.Title = title
		err = s.commit(a, nil)
		if err == nil {
			// Share the archive operation's exclusion against turns and rebinding.
			a.archiving = true
			defer func() { a.archiving = false }()
		}
	}
	if err != nil {
		return RenameReceipt{}, err
	}
	if s.renaming == nil {
		s.renaming = make(map[string]bool)
	}
	key := r.key()
	s.renaming[key] = true
	defer delete(s.renaming, key)
	s.wg.Add(1)
	defer s.wg.Done()
	receipt := func() RenameReceipt {
		s.mu.Unlock()
		defer s.mu.Lock()
		return s.renameNative(r, title)
	}()
	if receipt.Confirmed && !s.closed && !s.broken {
		// Refresh can update unrelated index metadata while the native operation runs.
		v, e := s.indexed(key)
		if e == nil && !v.Removed && v.Project == r.Project && v.Profile == r.Profile && v.Program == r.Program && v.Thread == r.Thread && v.Namespace == r.Namespace && (!indexed || v.Alias == title) {
			v.Alias, v.Title = "", title
			v.TitleConfirmedAt = time.Now().UnixNano()
			if _, e = s.db.Exec("UPDATE session_index SET data=? WHERE id=?", string(encode(v)), key); e != nil {
				receipt.Message = "原端标题已确认，索引刷新失败，已保留本地名称"
			}
			s.boardCache = boardCache{}
		}
	}
	return receipt, nil
}

var renameUnavailable = RenameReceipt{Message: "原线程或数据源暂不可用，请在原客户端核对"}
var renameUnknown = RenameReceipt{Message: "原端改名结果待核对，请刷新原客户端，未自动重试"}
var renameConfirmed = RenameReceipt{Confirmed: true, Message: "已回读并确认原端标题"}

func (s *Service) renameNative(r renameTarget, title string) RenameReceipt {
	if s.catalog == nil || !s.catalog.Recognizes(r.Agent, r.Program) {
		return RenameReceipt{Message: "原安装暂不可用，未向原端提交"}
	}
	ctx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
	defer cancel()
	rename := channelFor(r.Agent).rename
	if rename == nil {
		return renameUnavailable
	}
	return rename(s, ctx, r, title)
}
func renameCodexThread(s *Service, ctx context.Context, r renameTarget, title string) RenameReceipt {
	info, e := s.InspectAgent(r.Agent, r.Program, false)
	if e != nil || info.Path != r.Program || !info.Usable() || !info.DeclaresRename {
		return RenameReceipt{Message: "当前 Codex 未确认支持 thread/name/set，未向原端提交"}
	}
	return r.renameCodex(ctx, info, title)
}
func renameOpenThread(_ *Service, ctx context.Context, r renameTarget, title string) RenameReceipt {
	version := cliOutput(ctx, r.Program, "--version")
	if version != "" {
		return r.renameOpenCode(ctx, version, title)
	}
	return renameUnavailable
}
