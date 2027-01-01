package live

import (
	"errors"
	"io/fs"
	"path/filepath"
	"slices"
)

type ArchiveRow struct {
	LocalReason, ArchiveFailure                                  string
	LocalOption                                                  bool
	ID, Project, Title, Directory, Branch, Block, Protect, Token string
	Bytes                                                        int64
	Seq                                                          int64
	Archived                                                     bool
}
type ArchiveRequest struct {
	ID, Token        string
	Clean, LocalOnly bool
}

func (a *session) archiveBlock() string {
	switch {
	case a.cleanupBot != "":
		return "正在归档，请稍后"
	case a.archiving:
		return "正在同步会话信息，请等待本次操作结束"
	}
	return a.executionArchiveBlock()
}

func (a *session) executionArchiveBlock() string {
	switch {
	case a.shipping():
		return "正在交付，请等待交付完成"
	case a.waiting():
		return "有待答复的请求，请先在待处理中处理"
	case len(a.Queue) > 0 || a.State == "waiting_model":
		return "有排队消息，请先处理队列"
	case a.ExecutionID != "" || a.State != "ready" && a.State != "offline":
		return "正在执行，请先停止或等待完成"
	case a.PendingNative || a.unconfirmed():
		return "消息状态待确认，请先回到会话核对"
	}
	return ""
}
func (s *Service) archiveRow(a *session) ArchiveRow {
	r := ArchiveRow{Block: a.archiveBlock(), ArchiveFailure: a.archiveFailure(), LocalOption: a.localOption(), LocalReason: localArchiveReason(a), ID: a.ID, Project: a.Directory, Title: a.Title, Directory: a.Workspace, Branch: a.TaskBranch, Seq: a.seq, Archived: a.Archived}
	if a.checking {
		r.Block = "正在核对原会话，请等待核对完成后重试"
	}
	if a.TaskID != "" {
		b, e := batchFrom(s.db, a.BatchID)
		if e != nil || !slices.ContainsFunc(b.Tasks, func(t Task) bool { return t.ID == a.TaskID }) {
			r.Block = "无法核对任务归属，请刷新任务列表"
		} else {
			for _, t := range b.Tasks {
				if t.ID != a.TaskID {
					continue
				}
				if t.holdsResources() {
					r.Block = "任务正在持续跟进，请先停止跟进"
					return r
				}
				if t.Lease != nil && (t.Lease.State != "ready" || t.Lease.Key != a.TreeKey || t.Lease.Path != a.Workspace || t.Lease.Owner != a.TaskID) {
					r.Protect = "工作树归属已变化"
				}
				if t.SessionID != a.ID {
					r.Protect = "工作区由后续执行使用"
				} else if t.State != "analyzed" && t.State != "verified" {
					r.Block = "Bot 任务尚未结束，请先在我的 Bot 中处理"
				}
			}
		}
	}
	if r.Directory == "" {
		r.Protect = "没有专属工作树"
	} else if a.Cleaned {
		r.Protect = "工作树已回收"
	}
	return r
}
func (s *Service) inspectTree(a *session, r *ArchiveRow) {
	if r.Block == "" && r.Protect == "" {
		switch {
		case r.Directory != filepath.Join(filepath.Dir(s.directory), "worktrees", a.treeOwner()) || !a.validTree():
			r.Protect = "无法确认工作树身份"
		default:
			status, e := gitAt(r.Directory, "status", "--porcelain=v1", "--untracked-files=all", "--ignored")
			if e != nil || status != "" {
				r.Protect = "有未提交、更改或忽略文件，保留目录"
			}
			_ = filepath.WalkDir(r.Directory, func(path string, d fs.DirEntry, e error) error {
				if e != nil {
					r.Protect = "部分文件无法核对"
					return nil
				}
				if d.Type().IsRegular() {
					if st, e := d.Info(); e == nil {
						r.Bytes += st.Size()
					}
				}
				return nil
			})
		}
	}
	r.Token = digest(encode(r))
}
func (s *Service) ArchivePreview() ([]ArchiveRow, error) {
	s.mu.Lock()
	if s.closed || s.broken {
		s.mu.Unlock()
		return nil, unavailable
	}
	rows := []ArchiveRow{}
	var items []*session
	for _, id := range s.order {
		a := s.sessions[id]
		if a.Planner || a.Removed || a.Detached {
			continue
		}
		rows = append(rows, s.archiveRow(a))
		items = append(items, &session{Session: a.Session})
	}
	s.mu.Unlock()
	for i, a := range items {
		s.inspectTree(a, &rows[i])
	}
	return rows, nil
}

type ArchiveResult struct {
	ID, Title, Scope, Message string
	RetrySeq                  int64
}

func (s *Service) Archive(req []ArchiveRequest) ([]ArchiveResult, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return nil, unavailable
	}
	result := make([]ArchiveResult, 0, len(req))
	for _, c := range req {
		row, err := s.archiveItem(c)
		if err != nil {
			return result, err
		}
		result = append(result, row)
	}
	return result, nil
}

func (s *Service) archiveItem(c ArchiveRequest) (ArchiveResult, error) {
	a := s.sessions[c.ID]
	row := ArchiveResult{ID: c.ID, Title: c.ID, Scope: "failed", Message: "本地记录已变化，请刷新后重新核对"}
	if a == nil || a.Planner || a.Removed || a.Detached {
		return row, nil
	}
	row.Title = a.Title
	r := s.archiveRow(a)
	if r.Block != "" {
		row.Message = r.Block
		return row, nil
	}
	s.inspectTree(a, &r)
	if r.Token != c.Token {
		return row, nil
	}
	if !a.Archived {
		if !r.LocalOption && c.LocalOnly != (r.LocalReason != "") {
			row.Message = "归档范围已变化，请重新核对"
			return row, nil
		}
		if r.LocalOption && c.LocalOnly && c.Clean {
			row.Message = "仅在 Argus 归档时请取消清理工作区"
			return row, nil
		}
		if err := s.archiveSession(a, c.LocalOnly, nil, ""); err != nil {
			if s.broken || s.closed {
				return row, err
			}
			row.Message = err.Error()
			if a.archiveFailure() != "" {
				row.RetrySeq = a.seq
			}
			return row, nil
		}
		row.Scope = "synced"
		if c.LocalOnly {
			row.Scope = "local"
		}
	} else {
		row.Scope = "existing"
	}
	row.Message = "保留文件"
	if c.Clean {
		var err error
		row.Message, err = s.cleanArchived(a)
		return row, err
	}
	return row, nil
}

func (s *Service) cleanArchived(a *session) (string, error) {
	// Recheck workspace identity and dirtiness after native IO.
	r := s.archiveRow(a)
	s.inspectTree(a, &r)
	if r.Block != "" {
		return r.Block + "，未清理", nil
	}
	if r.Protect != "" {
		return r.Protect + "，未清理", nil
	}
	if _, e := s.bind(a.ProjectID, a.Directory); e != nil {
		return "项目已变化", nil
	}
	if _, e := gitAt(a.Directory, "worktree", "remove", "--", a.Workspace); e != nil {
		return "清理未完成", nil
	}
	a.Cleaned = true
	if a.TaskID != "" {
		b, e := batchFrom(s.db, a.BatchID)
		if e != nil {
			return "", e
		}
		for i, t := range b.Tasks {
			if t.ID == a.TaskID && t.SessionID == a.ID && t.Lease != nil {
				b.Tasks[i].Lease.State = "released"
				if e = s.saveBatch(&b); e != nil {
					return "", e
				}
			}
		}
	}
	if e := s.commit(a, nil); e != nil {
		return "", e
	}
	return "已移除工作树，分支保留", nil
}
func (s *Service) RestoreArchive(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	a := s.sessions[id]
	if s.closed || s.broken || a == nil || a.archiving || !a.Archived {
		return stale
	}
	if a.SourceArchived || a.Removed {
		return errors.New("请先在原客户端取消归档并同步")
	}
	if a.Cleaned {
		return errors.New("已移除工作树，可查看归档记录或交接到新会话")
	}
	local := localArchiveReason(a) != ""
	if !local {
		if err := s.syncArchive(a, false, nil); err != nil {
			return err
		}
		a.Notice = "Argus 与 Codex 已同步恢复，可连接原线程继续"
	} else {
		a.Notice = localArchiveReason(a) + "，仅恢复 Argus 本地历史"
	}
	a.Archived, a.LocalArchived = false, false
	err := s.commit(a, nil)
	if err != nil && !local {
		return errors.New("Codex 已恢复，Argus 本地保存未确认，请重新核对")
	}
	return err
}
