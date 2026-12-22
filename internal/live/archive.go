package live

import (
	"errors"
	"io/fs"
	"path/filepath"
)

type ArchiveRow struct {
	ID, Project, Title, Directory, Branch, Block, Protect, Token string
	Bytes                                                        int64
	Seq                                                          int64
	Archived                                                     bool
}
type ArchiveRequest struct {
	ID, Token string
	Clean     bool
}

func (s *Service) archiveRow(a *session) ArchiveRow {
	r := ArchiveRow{ID: a.ID, Project: a.Directory, Title: a.Title, Directory: a.Workspace, Branch: a.TaskBranch, Seq: a.seq, Archived: a.Archived}
	if a.shipping() || a.ExecutionID != "" || a.waiting() || a.unconfirmed() || len(a.Queue) > 0 || a.State != "ready" && a.State != "offline" {
		r.Block = "正在执行或有未处理的请求"
	}
	if a.TaskID != "" {
		b, e := batchFrom(s.db, a.BatchID)
		if e != nil {
			r.Block = "无法核对任务归属"
		} else {
			for _, t := range b.Tasks {
				if t.ID != a.TaskID {
					continue
				}
				if t.SessionID != a.ID {
					r.Protect = "工作区由后续执行使用"
				} else if t.State != "analyzed" && t.State != "verified" {
					r.Block = "任务尚未结束"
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
		if a.Planner {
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
func (s *Service) Archive(req []ArchiveRequest) ([]string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return nil, unavailable
	}
	var result []string
	for _, c := range req {
		a := s.sessions[c.ID]
		if a == nil || a.Planner {
			continue
		}
		r := s.archiveRow(a)
		s.inspectTree(a, &r)
		if r.Block != "" || r.Token != c.Token {
			result = append(result, r.Title+" · 状态有变，已保留")
			continue
		}
		if !a.Archived {
			a.disconnect("已归档")
			a.Archived = true
			if e := s.commit(a, nil); e != nil {
				return result, e
			}
		}
		if c.Clean {
			if r.Protect != "" {
				result = append(result, r.Title+" · "+r.Protect)
				continue
			}
			if _, e := s.bind(a.ProjectID, a.Directory); e != nil {
				result = append(result, r.Title+" · 项目已变化")
				continue
			}
			if _, e := gitAt(a.Directory, "worktree", "remove", "--", a.Workspace); e != nil {
				result = append(result, r.Title+" · 已归档，清理未完成")
				continue
			}
			a.Cleaned = true
			if e := s.commit(a, nil); e != nil {
				return result, e
			}
			result = append(result, r.Title+" · 已归档并移除工作树，分支保留")
		} else {
			result = append(result, r.Title+" · 已归档，保留文件")
		}
	}
	return result, nil
}
func (s *Service) RestoreArchive(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	a := s.sessions[id]
	if s.closed || s.broken || a == nil || !a.Archived {
		return stale
	}
	if a.Cleaned {
		return errors.New("已移除工作树，可查看归档记录或交接到新会话")
	}
	a.Archived = false
	a.Notice = "已恢复历史"
	return s.commit(a, nil)
}
