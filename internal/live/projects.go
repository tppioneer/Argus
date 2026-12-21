package live

import (
	"database/sql"
	"errors"
	"fmt"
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

func (s *Service) migrate(version int) error {
	if version == 10 {
		return nil
	}
	if version != 0 {
		backup := filepath.Join(filepath.Dir(s.directory), "db", fmt.Sprintf("codex-v%d-%s.db", version, uid()))
		if _, err := s.db.Exec("VACUUM INTO ?", backup); err != nil {
			return err
		}
	}
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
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
	migrations += catalogSchema
	if _, err = tx.Exec(migrations); err != nil {
		return err
	}
	var check string
	if err = tx.QueryRow("PRAGMA quick_check").Scan(&check); err != nil || check != "ok" {
		return unavailable
	}
	if _, err = tx.Exec("PRAGMA user_version=10"); err != nil {
		return err
	}
	return tx.Commit()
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
	rows, err := s.db.Query("SELECT p.id,p.directory,p.identity,coalesce(d.name,''),coalesce(d.icon,'orbit'),coalesce(d.hidden,0) FROM live_projects p LEFT JOIN project_display d ON d.project_id=p.id ORDER BY p.rowid DESC")
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var p Project
		if err = rows.Scan(&p.ID, &p.Directory, &p.key, &p.Name, &p.Icon, &p.Hidden); err != nil {
			return err
		}
		if p.Name == "" {
			p.Name = filepath.Base(p.Directory)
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
