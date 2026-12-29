package live

import (
	"context"
	"errors"
	"path/filepath"
	"strings"
	"time"
)

const localChoice = "仅在 Argus 归档"

// A failed attempt grants a new choice only for its exact local revision.
func (a *session) archiveFailure() string {
	if a.archiveFailedAt != 0 && a.archiveFailedAt == a.seq {
		return a.Notice
	}
	return ""
}
func (a *session) localOption() bool {
	return !a.Archived && localArchiveReason(a) == "" && (a.NativeState == "missing" || a.NativeState == "unavailable" || a.archiveFailure() != "")
}
func localArchiveReason(a *session) string {
	switch {
	case a.LocalArchived:
		return localChoice
	case a.Imported && a.Namespace == "":
		return "导入的只读副本"
	case a.NativeState == "deleted":
		return "原会话已删除"
	case a.Thread == "":
		return "未绑定原生会话"
	case a.Installation.Agent != "codex":
		return "当前 Agent 通道不支持归档同步"
	case a.Program == "" || a.Profile == "":
		return "未绑定原安装或配置"
	}
	return ""
}

// The single-record path returns duration data only; no transcript or account details.
type ArchiveTiming map[string]int64

func (m ArchiveTiming) mark(name string, start time.Time) {
	if m != nil {
		m[name] += time.Since(start).Microseconds()
	}
}
func (s *Service) ArchiveOne(id string, seq int64, reason string) (ArchiveTiming, error) {
	return s.archiveOne(id, seq, reason, "", 0)
}

// ArchiveBoardSession uses the existing archive scope and confirmation revision.
// Only the selected board is unlinked, in the final local archive transaction.
func (s *Service) ArchiveBoardSession(board string, revision int, id string, seq int64, reason string) (ArchiveTiming, error) {
	if board == "" {
		return nil, changedBoard
	}
	return s.archiveOne(id, seq, reason, board, revision)
}

func (s *Service) archiveOne(id string, seq int64, reason, board string, revision int) (ArchiveTiming, error) {
	elapsed := ArchiveTiming{}
	start := time.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	a := s.sessions[id]
	if s.closed || s.broken || a == nil || a.Planner || a.Removed || a.Archived || a.seq != seq {
		return elapsed, stale
	}
	if board != "" {
		var present int
		if s.db.QueryRow("SELECT 1 FROM boards b JOIN board_members m ON m.board=b.id WHERE b.id=? AND b.revision=? AND m.subject=?", board, revision, boardKey(a)).Scan(&present) != nil {
			return elapsed, changedBoard
		}
	}
	r := s.archiveRow(a)
	if r.Block != "" {
		return elapsed, errors.New(r.Block)
	}
	if r.LocalReason != reason && !(r.LocalOption && reason == localChoice) {
		return elapsed, errors.New("归档范围已变化，请重新核对")
	}
	elapsed.mark("preview", start)
	return elapsed, s.archiveSession(a, reason != "", elapsed, board)
}
func (s *Service) archiveSession(a *session, local bool, elapsed ArchiveTiming, board string) error {
	status := localChoice
	if !local {
		if e := s.syncArchive(a, true, elapsed); e != nil {
			return e
		}
		status = "Argus 与 Codex 已同步归档"
	}
	start := time.Now()
	a.LocalArchived = local
	a.disconnect(status)
	a.Archived = true
	e := s.commitSession(a, nil, board)
	elapsed.mark("commit", start)
	if e != nil && !local {
		return errors.New("Codex 已归档，Argus 本地保存未确认，请重新核对")
	}
	return e
}
func (s *Service) codexArchive(a *session, archive bool, elapsed ArchiveTiming) error {
	start := time.Now()
	info, e := s.InspectAgent("codex", a.Program, false)
	if e != nil || !info.Usable() || info.Path != a.Program {
		return errors.New("原 Codex 安装不可用，请重新检测")
	}
	a.Installation = info
	elapsed.mark("installation", start)
	start = time.Now()
	ctx, cancel := context.WithTimeout(context.Background(), 18*time.Second)
	defer cancel()
	err := errors.New("Codex 未连接，原线程状态待核对")
	withCodex(ctx, a.Program, a.Directory, func(hello result, call codexRPC) {
		elapsed.mark("initialize", start)
		defer func() { start = time.Now() }()
		rpc := call
		call = func(id, method string, params object, v any) bool {
			began := time.Now()
			defer elapsed.mark(id, began)
			return rpc(id, method, params, v)
		}
		// Use the same platform, CLI version, profile and account checks as resume.
		next, _, why := a.receive(action{method: "initialize"}, frame{Result: encode(hello)})
		if why != "" || next.method != "account/read" {
			err = errors.New("无法核对原 Codex 安装")
			return
		}
		var account result
		if !call("account", next.method, next.params, &account) {
			err = errors.New("Codex 账号不可用")
			return
		}
		read, _, why := a.receive(next, frame{Result: encode(account)})
		if why != "" || read.method != "thread/read" {
			err = errors.New("无法核对原 Codex 账号或配置目录")
			return
		}
		state := func(id string) (bool, bool) {
			var r struct {
				Thread struct {
					ID, Cwd, ModelProvider, Path string
					Status                       struct{ Type string }
				}
			}
			if a.WorkerAccess != "" && !a.Cleaned && !a.validTree() {
				return false, false
			}
			if !call(id, read.method, read.params, &r) || r.Thread.ID != a.Thread || !samePath(r.Thread.Cwd, a.protocolDirectory()) || r.Thread.ModelProvider != a.Provider {
				return false, false
			}
			if r.Thread.Status.Type == "active" {
				return false, false
			}
			if a.isArchivedRollout(r.Thread.Path) {
				return true, samePath(filepath.Dir(r.Thread.Path), filepath.Join(hello.CodexHome, "archived_sessions"))
			}
			if !filepath.IsAbs(r.Thread.Path) || !strings.HasSuffix(filepath.Base(r.Thread.Path), "-"+a.Thread+".jsonl") {
				return false, false
			}
			// Windows may return an extended-length or long form of CODEX_HOME.
			for dir := filepath.Dir(r.Thread.Path); dir != filepath.Dir(dir); dir = filepath.Dir(dir) {
				if strings.EqualFold(filepath.Base(dir), "sessions") && samePath(dir, filepath.Join(hello.CodexHome, "sessions")) {
					return false, true
				}
			}
			return false, false
		}
		current, ok := state("before")
		if !ok {
			err = errors.New("无法确认 Codex 原线程或线程正忙，请核对账号与配置后重试")
			return
		}
		if current == archive {
			err = nil
			return
		}
		method := "thread/archive"
		if !archive {
			method = "thread/unarchive"
		}
		var receipt object
		accepted := call("update", method, object{"threadId": a.Thread}, &receipt)
		current, ok = state("after")
		switch {
		case ok && current == archive:
			err = nil
		case !ok:
			if archive {
				err = errors.New("Agent 端归档结果未确认，请重试同步")
			} else {
				err = errors.New("Agent 端恢复结果未确认，请重试恢复")
			}
		case !accepted:
			err = errors.New("Codex 未受理，请检查版本与线程占用后重试")
		default:
			err = errors.New("Codex 尚未同步，请重试")
		}
	})
	elapsed.mark("exit", start)
	return err
}

// Enter and return holding s.mu. Other sessions continue streaming during IO.
func (s *Service) syncArchive(a *session, target bool, elapsed ArchiveTiming) error {
	a.archiving = true
	defer func() { a.archiving = false }()
	var stopped <-chan struct{}
	if a.link != nil {
		stopped = a.link.stopped
		a.disconnect("正在核对 Codex 归档状态")
		if err := s.commit(a, nil); err != nil {
			return err
		}
	}
	seq := a.seq
	copy := &session{Session: a.Session}
	s.wg.Add(1)
	s.mu.Unlock()
	var err error
	if stopped != nil {
		select {
		case <-stopped:
		case <-time.After(5 * time.Second):
			err = errors.New("正在断开 Codex 连接，请重试")
		}
	}
	if err == nil {
		err = s.codexArchive(copy, target, elapsed)
	}
	s.mu.Lock()
	s.wg.Done()
	if s.closed || s.broken {
		return unavailable
	}
	if seq != a.seq || s.sessions[a.ID] != a {
		return errors.New("本地记录已变化，请刷新列表并核对 Agent 端归档状态")
	}
	if err != nil {
		a.Notice = err.Error() + "，Argus 归档状态未改变"
		if e := s.commit(a, nil); e != nil {
			return e
		}
		if target {
			a.archiveFailedAt = a.seq
		}
		return errors.New(a.Notice)
	}
	if target {
		a.NativeState, a.NativeReason = "archived", ""
	} else {
		a.NativeState, a.NativeReason = "available", ""
	}
	return nil
}
