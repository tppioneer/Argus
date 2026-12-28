package live

import (
	"errors"
	"io/fs"
	"path/filepath"
)

type ArchiveRow struct {
	LocalReason                                                  string
	ID, Project, Title, Directory, Branch, Block, Protect, Token string
	Bytes                                                        int64
	Seq                                                          int64
	Archived                                                     bool
}
type ArchiveRequest struct {
	ID, Token        string
	Clean, LocalOnly bool
}

func (s *Service) archiveRow(a *session) ArchiveRow {
	r := ArchiveRow{LocalReason: localArchiveReason(a), ID: a.ID, Project: a.Directory, Title: a.Title, Directory: a.Workspace, Branch: a.TaskBranch, Seq: a.seq, Archived: a.Archived}
	if a.archiving || a.shipping() || a.ExecutionID != "" || a.waiting() || a.unconfirmed() || len(a.Queue) > 0 || a.State != "ready" && a.State != "offline" {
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
				if t.Lease != nil && (t.Lease.State != "ready" || t.Lease.Key != a.TreeKey || t.Lease.Path != a.Workspace || t.Lease.Owner != a.TaskID) {
					r.Protect = "工作树归属已变化"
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
		if a.Planner || a.Removed {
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
		if a == nil || a.Planner || a.Removed {
			continue
		}
		r := s.archiveRow(a)
		s.inspectTree(a, &r)
		if r.Block != "" || r.Token != c.Token {
			result = append(result, r.Title+" · 状态有变，已保留")
			continue
		}
		status := "已归档"
		if !a.Archived {
			if r.LocalReason != "" {
				if !c.LocalOnly {
					result = append(result, r.Title+" · "+r.LocalReason+"，未同步")
					continue
				}
				status = "仅整理 Argus 副本"
			} else {
				if c.LocalOnly {
					result = append(result, r.Title+" · 请重新核对范围")
					continue
				}
				if err := s.syncArchive(a, true, nil); err != nil {
					if s.closed || s.broken {
						return result, err
					}
					result = append(result, r.Title+" · "+err.Error())
					continue
				}
				status = "Argus 与 Codex 已同步归档"
			}
			a.disconnect(status)
			a.Archived = true
			if e := s.commit(a, nil); e != nil {
				if c.LocalOnly {
					return result, e
				}
				return result, errors.New("Codex 已归档，Argus 本地保存未确认，请重新核对")
			}
		}
		if c.Clean {
			// Recheck workspace identity and dirtiness after native IO.
			r = s.archiveRow(a)
			s.inspectTree(a, &r)
			if r.Block != "" {
				result = append(result, r.Title+" · "+status+"，"+r.Block+"，未清理")
				continue
			}
			if r.Protect != "" {
				result = append(result, r.Title+" · "+status+"，"+r.Protect)
				continue
			}
			if _, e := s.bind(a.ProjectID, a.Directory); e != nil {
				result = append(result, r.Title+" · "+status+"，项目已变化")
				continue
			}
			if _, e := gitAt(a.Directory, "worktree", "remove", "--", a.Workspace); e != nil {
				result = append(result, r.Title+" · "+status+"，清理未完成")
				continue
			}
			a.Cleaned = true
			if a.TaskID != "" {
				b, e := batchFrom(s.db, a.BatchID)
				if e != nil {
					return result, e
				}
				for i, t := range b.Tasks {
					if t.ID == a.TaskID && t.SessionID == a.ID && t.Lease != nil {
						b.Tasks[i].Lease.State = "released"
						if e = s.saveBatch(&b); e != nil {
							return result, e
						}
					}
				}
			}
			if e := s.commit(a, nil); e != nil {
				return result, e
			}
			result = append(result, r.Title+" · "+status+"并移除工作树，分支保留")
		} else {
			result = append(result, r.Title+" · "+status+"，保留文件")
		}
	}
	return result, nil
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
	if localArchiveReason(a) == "" {
		if err := s.syncArchive(a, false, nil); err != nil {
			return err
		}
		a.Notice = "Argus 与 Codex 已同步恢复，可连接原线程继续"
	} else {
		a.Notice = localArchiveReason(a) + "，仅恢复 Argus 本地历史"
	}
	a.Archived = false
	err := s.commit(a, nil)
	if err != nil && localArchiveReason(a) == "" {
		return errors.New("Codex 已恢复，Argus 本地保存未确认，请重新核对")
	}
	return err
}
