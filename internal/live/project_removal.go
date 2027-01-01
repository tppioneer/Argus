package live

import (
	"database/sql"
	"errors"
	"slices"
)

// The parent row owns durable IDs and history. Keep it out of the active
// project collection without changing the sidebar display preference.
const removalSchema = `CREATE TABLE removed_projects(project TEXT PRIMARY KEY REFERENCES live_projects(id));`

func (s *Service) removedProject(dir, key string) (Project, bool) {
	for _, p := range s.removedProjects {
		if p.key == key && samePath(p.Directory, dir) {
			return p, true
		}
	}
	return Project{}, false
}

func (s *Service) projectRemoved(id string) bool {
	_, removed := s.removedProjects[id]
	return removed
}

// Only explicit additions (including selected sync sources) may restore
// ownership. Never use the path alone to attach a different repository.
func restoreProject(tx *sql.Tx, p Project) error {
	result, e := tx.Exec("DELETE FROM removed_projects WHERE project=?", p.ID)
	if e != nil {
		return unavailable
	}
	if n, e := result.RowsAffected(); e != nil || n != 1 {
		return stale
	}
	_, e = tx.Exec("INSERT INTO project_display VALUES(?,?,?,0) ON CONFLICT(project_id) DO UPDATE SET name=excluded.name,icon=excluded.icon,hidden=0", p.ID, p.Name, p.Icon)
	return e
}

func (s *Service) invalidateProjectScans() {
	s.projectRevision++
	clear(s.scans)
	s.boardCache = boardCache{}
}

func (s *Service) RemoveProject(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return unavailable
	}
	index := slices.IndexFunc(s.projects, func(p Project) bool { return p.ID == id })
	if index < 0 {
		return stale
	}
	if s.syncProjects[id] != nil {
		return errors.New("正在同步该项目，请在本次同步结束后移除")
	}
	for _, a := range s.sessions {
		if a.ProjectID != id {
			continue
		}
		if a.checking || a.archiving || a.ExecutionID != "" || len(a.Queue) > 0 || a.PendingNative || a.waiting() || a.unconfirmed() || a.shipping() || a.State != "offline" && a.State != "ready" {
			return errors.New("请先处理该项目中运行、排队或等待确认的任务，再移除项目")
		}
	}
	prefs, e := s.preferences()
	if e != nil {
		return e
	}
	delete(prefs.CodexSync, id)
	tx, e := s.db.Begin()
	if e != nil {
		return unavailable
	}
	defer tx.Rollback()
	var pending bool
	if e = tx.QueryRow(`SELECT EXISTS(
        SELECT 1 FROM bot_batches b
        WHERE json_extract(b.data,'$.ProjectID')=? AND (
            json_extract(b.data,'$.State') NOT IN ('done','cancelled')
 OR EXISTS(SELECT 1 FROM bot_tickets WHERE batch=b.id AND `+openFollowSQL+`)
            OR EXISTS(SELECT 1 FROM bot_wakes w WHERE w.batch=b.id AND w.state IN ('pending','ready','started'))
        ))`, id).Scan(&pending); e != nil {
		return unavailable
	}
	if pending {
		return errors.New("请先完成或取消该项目中未结束的 Bot 任务")
	}
	cfg := s.helperConfig(id)
	if cfg.Enabled {
		cfg.Enabled = false
		cfg.Revision++
		if saveHelper(tx, id, cfg) != nil {
			return unavailable
		}
	}
	if _, e = tx.Exec("INSERT INTO removed_projects(project) VALUES(?)", id); e != nil {
		return unavailable
	}
	if _, e = tx.Exec("DELETE FROM project_subscriptions WHERE project=?", id); e != nil {
		return unavailable
	}
	if _, e = tx.Exec("UPDATE agent_preferences SET data=?", string(encode(prefs))); e != nil || tx.Commit() != nil {
		return unavailable
	}
	delete(s.syncScopes, id)
	if cfg.Revision > 0 {
		s.replaceHelper(id, cfg)
	}
	s.removedProjects[id] = s.projects[index]
	s.projects = slices.Delete(s.projects, index, index+1)
	s.invalidateProjectScans()
	for _, a := range s.sessions {
		if a.ProjectID == id && a.State == "ready" {
			a.disconnect("项目已移除，重新添加后可恢复连接")
		}
	}
	return nil
}
