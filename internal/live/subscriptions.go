package live

import (
	"database/sql"
	"encoding/json"
	"errors"
	"path/filepath"
	"time"
)

const subscriptionSchema = `
CREATE TABLE project_subscriptions(project TEXT PRIMARY KEY REFERENCES live_projects(id),data TEXT NOT NULL);
CREATE TABLE session_index(id TEXT PRIMARY KEY,project TEXT NOT NULL REFERENCES live_projects(id),data TEXT NOT NULL);
CREATE INDEX session_index_project ON session_index(project);
`

type SubscriptionSource struct {
	Token, Agent, Label, Kind string
	Origin                    string `json:",omitempty"`
	Count                     int
	Selected                  bool
}
type sourceScope struct {
	SubscriptionSource
	Program, Namespace, Profile string
}
type subscription struct {
	Sources  []sourceScope
	Auto     bool
	Updated  int64
	Revision string
	Issues   []string
}
type CatalogProject struct {
	ID, Directory, Name string
	Sources             []SubscriptionSource
	Auto                bool
	Updated             int64
	Issues              []string
}
type IndexItem struct {
	Alias, ListProjectID                                        string `json:",omitempty"`
	Removed, Pinned, LocalArchive, SourceArchived, SourceActive bool   `json:",omitempty"`
	ID, Project, Session, Agent, Title, Label, Kind             string
	Updated                                                     int64
	Fresh                                                       bool
}
type indexRecord struct {
	TitleConfirmedAt int64 `json:",omitempty"`
	IndexItem
	Source, Thread, Namespace, Program, Profile, OriginID string
}
type SubscriptionView struct {
	Projects []CatalogProject
	Rows     []IndexItem
	Past     []IndexItem
}
type CatalogPreview struct {
	Scan     string
	Projects []CatalogProject
	Issues   []string
}
type catalogGroup struct {
	p      Project
	source sourceScope
	rows   []indexRecord
}
type catalogBatch struct {
	started int64
	at      time.Time
	groups  map[string]*catalogGroup
}
type catalogPlan struct {
	started int64
	p       Project
	cfg     subscription
	rows    []indexRecord
}

func loadSubscriptions(db *sql.DB) (map[string]subscription, error) {
	out := map[string]subscription{}
	rows, e := db.Query("SELECT project,data FROM project_subscriptions")
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var raw []byte
		var cfg subscription
		if rows.Scan(&id, &raw) != nil || json.Unmarshal(raw, &cfg) != nil {
			return nil, unavailable
		}
		out[id] = cfg
	}
	return out, rows.Err()
}
func (s *Service) SubscriptionState() (SubscriptionView, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.subscriptionView()
}
func (s *Service) subscriptionView() (SubscriptionView, error) {
	var v SubscriptionView
	if s.closed || s.broken {
		return v, unavailable
	}
	cfg, e := loadSubscriptions(s.db)
	if e != nil {
		return v, e
	}
	for _, p := range s.projects {
		if c, ok := cfg[p.ID]; ok {
			d := CatalogProject{ID: p.ID, Directory: p.Directory, Name: p.Name, Auto: c.Auto, Updated: c.Updated, Issues: c.Issues}
			for _, src := range c.Sources {
				d.Sources = append(d.Sources, src.SubscriptionSource)
			}
			v.Projects = append(v.Projects, d)
		}
	}
	linked := map[string]*session{}
	for _, a := range s.sessions {
		if a.Thread == "" {
			continue
		}
		if a.Profile == "local-index" {
			linked["codex/"+a.Thread] = a
		} else if !a.Imported {
			linked[nativeProduct(a.Installation.Agent)+"/"+a.Thread] = a
		} else {
			linked[indexKey(a.Installation.Agent, a.Namespace, a.Thread)] = a
		}
	}
	grouped, groupErr := s.groupedThreads()
	if groupErr != nil {
		return v, groupErr
	}
	rows, e := s.db.Query("SELECT data FROM session_index")
	if e != nil {
		return v, e
	}
	defer rows.Close()
	for rows.Next() {
		var b []byte
		var r indexRecord
		if rows.Scan(&b) != nil || json.Unmarshal(b, &r) != nil {
			return v, unavailable
		}
		if grouped[nativeProduct(r.Agent)+"/"+r.Thread] || r.Removed || s.projectRemoved(r.Project) {
			continue
		}
		if s.projectRemoved(r.ListProjectID) {
			r.ListProjectID = ""
		}
		if r.Alias != "" {
			r.Title = r.Alias
		}
		a := linked[r.ID]
		if a == nil {
			a = linked[nativeProduct(r.Agent)+"/"+r.Thread]
		}
		if a != nil {
			if !a.Imported || a.Archived || a.Detached || a.ProjectID != r.Project {
				continue
			}
			r.Session = a.ID
			r.Title = a.Title
		} else if r.LocalArchive || r.SourceArchived {
			v.Past = append(v.Past, r.IndexItem)
			continue
		}
		v.Rows = append(v.Rows, r.IndexItem)
	}
	return v, rows.Err()
}
func indexKey(agent, ns, id string) string {
	return digest(encode([]string{nativeProduct(agent), ns, id}))
}
func (s *Service) OpenIndexed(id string) (string, error) {
	s.mu.Lock()
	var b []byte
	var r indexRecord
	if s.closed || s.broken || s.db.QueryRow("SELECT data FROM session_index WHERE id=?", id).Scan(&b) != nil || json.Unmarshal(b, &r) != nil || s.projectRemoved(r.Project) || r.Removed || r.LocalArchive || r.SourceArchived {
		s.mu.Unlock()
		return "", stale
	}
	var local string
	var seq int64
	for _, a := range s.sessions {
		if a.Thread != r.Thread || a.ProjectID != r.Project {
			continue
		}
		if (a.Profile == "local-index" && r.Agent == "codex") || indexKey(a.Installation.Agent, a.Namespace, a.Thread) == id {
			if a.Detached || a.Archived || !a.Imported {
				s.mu.Unlock()
				return "", stale
			}
			local = a.ID
			seq = a.seq
		}
	}
	s.mu.Unlock()
	rows, e := s.boundRows(r.Agent, r.Program, r.Project, r.Thread, r.Namespace, r.Profile)
	if e != nil {
		return "", e
	}
	for _, row := range rows {
		if row.thread != r.Thread || row.namespace != r.Namespace || row.profile != r.Profile || row.sourceID != r.OriginID || row.project.ID != r.Project {
			continue
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		var latest []byte
		if s.closed || s.db.QueryRow("SELECT data FROM session_index WHERE id=?", id).Scan(&latest) != nil || string(latest) != string(b) {
			return "", stale
		}
		prefs, e := s.preferences()
		if e != nil || prefs.Products[nativeProduct(r.Agent)].Disconnected {
			return "", stale
		}
		local, e = s.bindNative(row, local, seq)
		if e == nil {
			r.Fresh = false
			_, e = s.db.Exec("UPDATE session_index SET data=? WHERE id=?", string(encode(r)), id)
		}
		return local, e
	}
	if r.Agent == "zcode" && zDesktopLayout(r.Program) {
		return "", errZSource
	}
	return "", errors.New("原会话未就绪，请核对来源或稍后重试")
}

func (s *Service) SetSyncPaused(project string, paused bool) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return unavailable
	}
	cfg, e := loadSubscriptions(s.db)
	if e != nil {
		return e
	}
	v, ok := cfg[project]
	if !ok || len(v.Sources) == 0 {
		return stale
	}
	v.Auto = !paused
	v.Revision = uid()
	_, e = s.db.Exec("UPDATE project_subscriptions SET data=? WHERE project=?", string(encode(v)), project)
	return e
}

// Commit metadata only. A missing row in a source never means deletion.
func (s *Service) persistPlans(plans []*catalogPlan, prefs AgentPreferences, manual bool) error {
	tx, e := s.db.Begin()
	if e != nil {
		return e
	}
	defer tx.Rollback()
	var added []Project
	bound := map[string]*session{}
	for _, a := range s.sessions {
		if a.Imported && a.Namespace != "" {
			bound[indexKey(a.Installation.Agent, a.Namespace, a.Thread)] = a
		}
	}
	var evidence []indexRecord
	for _, plan := range plans {
		p := plan.p
		if identity(p.Directory) != p.key || p.key == "" {
			return stale
		}
		if old, restoring := s.removedProject(p.Directory, p.key); restoring {
			if !manual || p.ID != "" {
				return stale
			}
			p = old
			p.Available, p.Hidden, p.Branch = true, false, branch(p.Directory)
			if e = restoreProject(tx, p); e != nil {
				return e
			}
			added = append(added, p)
		} else if p.ID == "" {
			p.ID = uid()
			p.Available = true
			p.Icon = "orbit"
			p.Name = filepath.Base(p.Directory)
			p.Branch = branch(p.Directory)
			if _, e = tx.Exec("INSERT INTO live_projects VALUES(?,?,?)", p.ID, p.Directory, p.key); e != nil {
				return e
			}
			added = append(added, p)
		} else if p.Hidden && manual {
			if _, e = tx.Exec("UPDATE project_display SET hidden=0 WHERE project_id=?", p.ID); e != nil {
				return e
			}
		}
		plan.p = p
		delete(prefs.CodexSync, p.ID)
		if _, e = tx.Exec("INSERT INTO project_subscriptions VALUES(?,?) ON CONFLICT(project) DO UPDATE SET data=excluded.data", p.ID, string(encode(plan.cfg))); e != nil {
			return e
		}
		for _, r := range plan.rows {
			if bound[r.ID] != nil && bound[r.ID].Removed {
				continue
			}
			r.Project = p.ID
			var b []byte
			e = tx.QueryRow("SELECT data FROM session_index WHERE id=?", r.ID).Scan(&b)
			if e == nil {
				var old indexRecord
				if json.Unmarshal(b, &old) != nil {
					return unavailable
				}
				if old.Project != p.ID || old.Removed || old.Profile != r.Profile || old.OriginID != r.OriginID {
					continue
				}
				r.Fresh = old.Fresh
				r.Pinned, r.Alias, r.ListProjectID, r.LocalArchive = old.Pinned, old.Alias, old.ListProjectID, old.LocalArchive
				// A preview or background scan started before the native write
				// may arrive late. Renaming need not change the agent's activity time.
				r.TitleConfirmedAt = old.TitleConfirmedAt
				if old.TitleConfirmedAt > plan.started {
					r.Title = old.Title
				}
				if old.Updated > r.Updated {
					r.Updated, r.Title = old.Updated, old.Title
				}
				// ApplySync previews may predate the last committed refresh.
				if manual || (!r.SourceActive && !r.SourceArchived) {
					r.SourceArchived, r.SourceActive = old.SourceArchived, old.SourceActive
				} else if bound[r.ID] != nil {
					evidence = append(evidence, r)
				}
				if old == r {
					continue
				}
			} else if e != sql.ErrNoRows {
				return e
			} else {
				if r.SourceArchived && bound[r.ID] == nil {
					continue
				}
				if !manual && bound[r.ID] != nil {
					evidence = append(evidence, r)
				}
			}
			if _, e = tx.Exec("INSERT INTO session_index VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data", r.ID, p.ID, string(encode(r))); e != nil {
				return e
			}
		}
	}
	if _, e = tx.Exec("UPDATE agent_preferences SET data=?", string(encode(prefs))); e != nil {
		return e
	}
	if e = tx.Commit(); e != nil {
		return e
	}
	for _, plan := range plans {
		for i, p := range s.projects {
			if p.ID == plan.p.ID && manual {
				s.projects[i].Hidden = false
			}
		}
	}
	s.boardCache = boardCache{}
	for _, p := range added {
		delete(s.removedProjects, p.ID)
	}
	if len(added) > 0 {
		s.invalidateProjectScans()
	}
	s.projects = append(added, s.projects...)
	for _, r := range evidence {
		if e = s.followArchive(bound[r.ID], r); e != nil {
			return e
		}
	}
	return nil
}
