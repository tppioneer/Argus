package live

import (
	"database/sql"
	"errors"
	"os"
	"path/filepath"
	"strings"
)

type Project struct {
	Icon                        string
	Hidden                      bool
	ID, Name, Directory, Branch string
	Available                   bool
	key                         string
}

const workbenchSchema = `
CREATE TABLE live_projects(id TEXT PRIMARY KEY, directory TEXT NOT NULL, identity TEXT NOT NULL, UNIQUE(directory,identity));
CREATE TABLE executions(execution_id TEXT PRIMARY KEY, project_id TEXT NOT NULL, session_id TEXT NOT NULL, task_id TEXT, command_id TEXT NOT NULL UNIQUE, state TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1);
CREATE TABLE native_turns(execution_id TEXT PRIMARY KEY REFERENCES executions, thread_id TEXT NOT NULL, turn_id TEXT NOT NULL, UNIQUE(thread_id,turn_id));
CREATE TABLE command_bindings(command_id TEXT PRIMARY KEY,execution_id TEXT NOT NULL REFERENCES executions);
`

func migrateLive(tx *sql.Tx, version int) error {
	migrations := ""
	if version < 2 {
		migrations = schema + workbenchSchema
	}
	if version < 3 {
		migrations += decisionSchema
	}
	if version < 4 {
		migrations += turnsSchema
	}
	if version < 5 {
		migrations += receiptSchema
	}
	if version < 6 {
		migrations += botSchema
	}
	if version < 7 {
		migrations += batchSchema
	}
	if version < 8 {
		migrations += allocationSchema
	}
	if version < 9 {
		migrations += agentPrefsSchema
	}
	if version < 10 {
		migrations += catalogSchema
	}
	if version < 11 {
		migrations += bindingSchema
	}
	if version < 12 {
		migrations += conversationSchema
	}
	if version < 13 {
		migrations += botWakeSchema
	}
	if version < 14 {
		migrations += `CREATE TABLE sent_images(session TEXT NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,message TEXT NOT NULL,ordinal INTEGER NOT NULL,data BLOB NOT NULL,PRIMARY KEY(session,message,ordinal));`
		migrations += "ALTER TABLE bot_conversations ADD COLUMN removed INTEGER NOT NULL DEFAULT 0;"
	}
	if version < 15 {
		migrations += subscriptionSchema
	}
	if version < 16 {
		migrations += boardSchema
	}
	if version < 17 {
		migrations += removalSchema
	}
	if version < 18 {
		migrations += botBoardSchema
	}
	if version < 19 {
		migrations += cleanupSchema
	}
	if version < 21 {
		migrations += assistantSchema
	}
	if version < 22 {
		migrations += botGroupingSchema
	}
	if version < 23 {
		migrations += ticketSchema
	}
	if version < 24 {
		migrations += assignmentSchema
	}
	if version < 25 {
		migrations += intakeSchema
	}
	if version < 26 {
		migrations += pluginSchema
	}
	if version < 27 {
		migrations += observationSchema
	}
	if version < 28 {
		migrations += effectSchema
	}
	_, err := tx.Exec(migrations + "PRAGMA user_version=28;")
	if err == nil && version < 23 {
		err = migrateTickets(tx)
	}
	if err == nil && version < 24 {
		err = migrateRounds(tx)
	}
	return err
}

func identity(dir string) string {
	if !filepath.IsAbs(dir) || strings.HasPrefix(dir, `\\`) {
		return ""
	}
	path, err := filepath.EvalSymlinks(dir)
	// Windows can expand the 8.3 name of the user profile or TEMP directory.
	// Match the resolved object, then compare its volume and index with the saved key.
	if err != nil || strings.HasPrefix(path, `\\`) || !samePath(path, dir) {
		return ""
	}
	f, err := os.Open(path)
	if err != nil {
		return ""
	}
	defer f.Close()
	st, err := f.Stat()
	if err != nil || !st.IsDir() {
		return ""
	}
	k, err := directoryKey(f)
	if err != nil {
		return ""
	}
	return k
}
func branch(dir string) string {
	git := filepath.Join(dir, ".git")
	if st, err := os.Lstat(git); err == nil && st.Mode().IsRegular() {
		name, _ := gitAt(dir, "branch", "--show-current")
		return name
	}
	if st, err := os.Lstat(git); err != nil || !st.IsDir() || st.Mode()&os.ModeSymlink != 0 {
		return ""
	}
	head := filepath.Join(git, "HEAD")
	if st, err := os.Lstat(head); err != nil || !st.Mode().IsRegular() || st.Size() > 4096 {
		return ""
	}
	raw, err := os.ReadFile(head)
	if err != nil {
		return ""
	}
	if name, ok := strings.CutPrefix(strings.TrimSpace(string(raw)), "ref: refs/heads/"); ok {
		return name
	}
	return ""
}
func (s *Service) projectsLoad() error {
	s.removedProjects = map[string]Project{}
	rows, err := s.db.Query("SELECT p.id,p.directory,p.identity,coalesce(d.name,''),coalesce(d.icon,'orbit'),coalesce(d.hidden,0),r.project IS NOT NULL FROM live_projects p LEFT JOIN removed_projects r ON p.id=r.project LEFT JOIN project_display d ON d.project_id=p.id ORDER BY p.rowid DESC")
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var p Project
		var removed bool
		if err = rows.Scan(&p.ID, &p.Directory, &p.key, &p.Name, &p.Icon, &p.Hidden, &removed); err != nil {
			return err
		}
		if p.Name == "" {
			p.Name = filepath.Base(p.Directory)
		}
		if removed {
			s.removedProjects[p.ID] = p
			continue
		}
		p.Available = p.key != "" && identity(p.Directory) == p.key
		if p.Available {
			p.Branch = branch(p.Directory)
		}
		s.projects = append(s.projects, p)
	}
	return rows.Err()
}
func (s *Service) register(dir string) (Project, error) {
	key := identity(dir)
	if key == "" {
		return Project{}, errors.New("无法确认本地项目身份，请重新选择目录")
	}
	for i, p := range s.projects {
		if p.key == key && samePath(p.Directory, dir) {
			p.Available = true
			p.Branch = branch(dir)
			s.projects[i] = p
			return p, nil
		}
	}
	p := Project{Icon: "orbit", ID: uid(), Name: filepath.Base(dir), Directory: dir, key: key, Available: true, Branch: branch(dir)}
	if _, err := s.db.Exec("INSERT INTO live_projects VALUES(?,?,?)", p.ID, dir, key); err != nil {
		return Project{}, unavailable
	}
	s.projects = append([]Project{p}, s.projects...)
	return p, nil
}

// UseDefaultProject registers or restores the internal default directory only
// when the user explicitly selects "使用默认目录". Repeated calls return the same ID.
func (s *Service) UseDefaultProject() (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return "", unavailable
	}
	if err := os.MkdirAll(s.directory, 0700); err != nil {
		return "", unavailable
	}
	if path, err := filepath.EvalSymlinks(s.directory); err == nil && samePath(path, s.directory) {
		s.directory = path
	}
	key := identity(s.directory)
	if key == "" {
		return "", errors.New("无法确认默认工作目录，请重试")
	}
	for i, p := range s.projects {
		if p.key == key && samePath(p.Directory, s.directory) {
			if p.Hidden {
				if err := s.updateDisplay(i, p.Name, p.Icon, false); err != nil {
					return "", err
				}
			}
			s.projects[i].Available = true
			s.projects[i].Branch = branch(s.directory)
			return p.ID, nil
		}
	}
	if old, removed := s.removedProject(s.directory, key); removed {
		old.Available, old.Hidden, old.Branch = true, false, branch(s.directory)
		tx, err := s.db.Begin()
		if err != nil {
			return "", unavailable
		}
		defer tx.Rollback()
		if err = restoreProject(tx, old); err != nil || tx.Commit() != nil {
			return "", unavailable
		}
		delete(s.removedProjects, old.ID)
		s.invalidateProjectScans()
		s.projects = append([]Project{old}, s.projects...)
		return old.ID, nil
	}
	p, err := s.register(s.directory)
	if err != nil {
		return "", err
	}
	s.invalidateProjectScans()
	return p.ID, nil
}

// Upgrade cleanup: remove an auto-generated, completely unused default
// conversation project without touching user repos or any existing data.
func (s *Service) cleanupUnusedDefaultProject() error {
	key := identity(s.directory)
	if key == "" {
		return nil
	}
	index := -1
	for i, p := range s.projects {
		if p.key == key && samePath(p.Directory, s.directory) {
			index = i
			break
		}
	}
	if index < 0 {
		return nil
	}
	p := s.projects[index]
	for _, a := range s.sessions {
		if a.ProjectID == p.ID || a.ListProjectID == p.ID {
			return nil
		}
	}
	if prefs, err := s.preferences(); err == nil {
		if _, ok := prefs.CodexSync[p.ID]; ok {
			return nil
		}
		if _, ok := prefs.Delivery[p.ID]; ok {
			return nil
		}
	}
	for _, query := range []string{
		"SELECT EXISTS(SELECT 1 FROM project_display WHERE project_id=?)",
		"SELECT EXISTS(SELECT 1 FROM session_index WHERE project=?)",
		"SELECT EXISTS(SELECT 1 FROM project_subscriptions WHERE project=?)",
		"SELECT EXISTS(SELECT 1 FROM project_bots WHERE project=?)",
		"SELECT EXISTS(SELECT 1 FROM bot_batches WHERE json_extract(data,'$.ProjectID')=?)",
		"SELECT EXISTS(SELECT 1 FROM executions WHERE project_id=?)",
	} {
		var used bool
		if err := s.db.QueryRow(query, p.ID).Scan(&used); err != nil {
			return err
		}
		if used {
			return nil
		}
	}
	if _, err := s.db.Exec("DELETE FROM live_projects WHERE id=?", p.ID); err != nil {
		return err
	}
	s.projects = append(s.projects[:index], s.projects[index+1:]...)
	return nil
}
func (s *Service) bind(id, dir string) (string, error) {
	for _, p := range s.projects {
		if (p.ID == id || id == "" && dir == s.directory) && dir == p.Directory && p.key != "" && identity(dir) == p.key {
			return p.ID, nil
		}
	}
	return "", errors.New("项目目录已变化，请重新选择。原会话仅供查阅")
}
func (s *Service) LookupOperation(id string) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.broken || s.closed {
		return "", unavailable
	}
	var session string
	err := s.db.QueryRow("SELECT session FROM live_operations WHERE id=?", id).Scan(&session)
	if err == sql.ErrNoRows {
		return "", nil
	}
	return session, err
}

type ProjectChoice struct{ Token, Directory string }

func (s *Service) PickProjectDirectory() (ProjectChoice, error) {
	if s.pick == nil {
		return ProjectChoice{}, unavailable
	}
	path, err := s.pick()
	if err != nil {
		return ProjectChoice{}, errors.New("无法打开目录选择器")
	}
	if path == "" {
		return ProjectChoice{}, nil
	}
	path, err = filepath.EvalSymlinks(path)
	if err != nil {
		return ProjectChoice{}, errors.New("请选择有效本地目录")
	}
	key := identity(path)
	if key == "" {
		return ProjectChoice{}, errors.New("请选择有效本地目录")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return ProjectChoice{}, unavailable
	}
	s.pendingProject = Project{ID: uid(), Directory: path, key: key}
	return ProjectChoice{s.pendingProject.ID, path}, nil
}

func (s *Service) CreateProject(token, name, icon string) (string, error) {
	title, err := catalogTitle(name, 100)
	if err != nil {
		return "", err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return "", unavailable
	}
	p := s.pendingProject
	if token == "" || token != p.ID || !projectIcon(icon) || identity(p.Directory) != p.key {
		return "", errors.New("请重新选择本地项目目录")
	}
	for i, v := range s.projects {
		if v.key == p.key && samePath(v.Directory, p.Directory) {
			if !v.Hidden {
				return "", errors.New("该目录已关联项目「" + v.Name + "」，请从项目管理打开")
			}
			if err = s.updateDisplay(i, title, icon, false); err != nil {
				return "", err
			}
			s.projects[i].Available = true
			s.projects[i].Branch = branch(p.Directory)
			s.pendingProject = Project{}
			return v.ID, nil
		}
	}
	old, restore := s.removedProject(p.Directory, p.key)
	p.ID, p.Name, p.Icon, p.Available, p.Branch = uid(), title, icon, true, branch(p.Directory)
	if restore {
		p.ID = old.ID
	}
	tx, err := s.db.Begin()
	if err != nil {
		return "", unavailable
	}
	defer tx.Rollback()
	if restore {
		err = restoreProject(tx, p)
	} else if _, err = tx.Exec("INSERT INTO live_projects VALUES(?,?,?)", p.ID, p.Directory, p.key); err == nil {
		_, err = tx.Exec("INSERT INTO project_display VALUES(?,?,?,0)", p.ID, title, icon)
	}
	if err != nil || tx.Commit() != nil {
		return "", unavailable
	}
	delete(s.removedProjects, p.ID)
	s.invalidateProjectScans()
	s.pendingProject = Project{}
	s.projects = append([]Project{p}, s.projects...)
	return p.ID, nil
}

// EditProject consumes only a host-issued folder token. Keep an immutable
// project identity for existing threads, worktrees and bot bindings.
func (s *Service) EditProject(id, token, name, icon string) (string, error) {
	return s.editProject(id, token, name, icon, nil)
}
func (s *Service) editProject(id, token, name, icon string, cfg *AssistantConfig) (string, error) {
	title, err := catalogTitle(name, 100)
	if err != nil {
		return "", err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken || !projectIcon(icon) {
		return "", unavailable
	}
	next := s.pendingProject
	if token != "" && (next.ID != token || next.key == "" || identity(next.Directory) != next.key) {
		return "", errors.New("文件夹已变化，请重新选择")
	}
	index := -1
	for j, p := range s.projects {
		if p.ID == id {
			index = j
		} else if token != "" && p.key == next.key {
			return "", errors.New("该文件夹已关联项目「" + p.Name + "」")
		}
	}
	if index < 0 {
		return "", stale
	}
	prev := s.projects[index]
	current := s.helperConfig(id)
	if cfg != nil && current.Revision != cfg.Revision {
		return "", stale
	}
	if token == "" || prev.key == next.key {
		if cfg == nil || *cfg == current {
			return id, s.updateDisplay(index, title, icon, prev.Hidden)
		}
		cfg.Revision++
		tx, e := s.db.Begin()
		if e != nil {
			return "", e
		}
		defer tx.Rollback()
		if _, e = tx.Exec("INSERT INTO project_display VALUES (?,?,?,?) ON CONFLICT(project_id) DO UPDATE SET name=excluded.name,icon=excluded.icon", id, title, icon, prev.Hidden); e != nil || saveHelper(tx, id, *cfg) != nil || tx.Commit() != nil {
			return "", unavailable
		}
		s.projects[index].Name, s.projects[index].Icon = title, icon
		s.boardCache = boardCache{}
		s.replaceHelper(id, *cfg)
		return id, nil
	}
	if cfg != nil && cfg.Enabled {
		return "", errors.New("更换项目目录时请先关闭项目助手，新目录保存后可重新开启")
	}
	keep := prev.Directory == s.directory
	var tracked bool
	if err = s.db.QueryRow("SELECT EXISTS(SELECT 1 FROM project_subscriptions WHERE project=?)", id).Scan(&tracked); err != nil {
		return "", unavailable
	}
	keep = keep || tracked
	for _, a := range s.sessions {
		if a.ProjectID == id || a.ListProjectID == id {
			keep = true
			break
		}
	}
	var linked bool
	if err = s.db.QueryRow("SELECT EXISTS(SELECT 1 FROM project_bots WHERE project=?)", id).Scan(&linked); err != nil {
		return "", unavailable
	}
	keep = keep || linked
	next.Name, next.Icon, next.Available, next.Branch, next.Hidden = title, icon, true, branch(next.Directory), prev.Hidden
	tx, err := s.db.Begin()
	if err != nil {
		return "", unavailable
	}
	defer tx.Rollback()
	if keep {
		next.ID = uid()
		_, err = tx.Exec("INSERT INTO live_projects VALUES(?,?,?)", next.ID, next.Directory, next.key)
	} else {
		next.ID = id
		_, err = tx.Exec("UPDATE live_projects SET directory=?,identity=? WHERE id=?", next.Directory, next.key, id)
	}
	if err != nil {
		return "", unavailable
	}
	if current.Revision > 0 {
		current.Enabled = false
		current.Revision++
		if saveHelper(tx, id, current) != nil {
			return "", unavailable
		}
	}
	if _, err = tx.Exec("INSERT INTO project_display VALUES(?,?,?,?) ON CONFLICT(project_id) DO UPDATE SET name=excluded.name,icon=excluded.icon", next.ID, title, icon, next.Hidden); err != nil || tx.Commit() != nil {
		return "", unavailable
	}
	if current.Revision > 0 {
		s.replaceHelper(id, current)
	}
	if keep {
		s.projects = append([]Project{next}, s.projects...)
	} else {
		s.projects[index] = next
	}
	s.pendingProject = Project{}
	return next.ID, nil
}
