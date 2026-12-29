package live

import (
	"database/sql"
	"encoding/json"
	"errors"
	"slices"
)

func (s *Service) indexed(id string) (indexRecord, error) {
	var b []byte
	var r indexRecord
	if err := s.db.QueryRow("SELECT data FROM session_index WHERE id=?", id).Scan(&b); err != nil {
		return r, err
	}
	if json.Unmarshal(b, &r) != nil || r.ID != id {
		return r, unavailable
	}
	return r, nil
}

// Operate on metadata before first open, without starting the source agent.
func (s *Service) OrganizeIndex(id, action, value string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.organizeIndex(id, action, value)
}
func (s *Service) organizeIndex(id, action, value string) error {
	if s.renaming[id] {
		return stale
	}
	if s.closed || s.broken {
		return unavailable
	}
	r, e := s.indexed(id)
	if e != nil || r.Removed {
		return stale
	}
	for _, a := range s.sessions {
		if a.Thread == r.Thread && (a.Profile == "local-index" && r.Agent == "codex" || nativeProduct(a.Installation.Agent) == nativeProduct(r.Agent) && (!a.Imported || a.Namespace == r.Namespace)) {
			return stale
		}
	}
	switch action {
	case "pin", "unpin":
		r.Pinned = action == "pin"
	case "move":
		if !slices.ContainsFunc(s.projects, func(p Project) bool { return p.ID == value }) {
			return stale
		}
		r.ListProjectID = value
	case "rename":
		r.Alias, e = catalogTitle(value, 100)
		if e != nil {
			return e
		}
	case "archive":
		r.LocalArchive = true
	case "restore":
		if !r.LocalArchive || r.SourceArchived {
			return errors.New("请先在原客户端取消归档并同步")
		}
		r.LocalArchive = false
	case "remove":
		r.Removed = true
	default:
		return stale
	}
	if _, e = s.db.Exec("UPDATE session_index SET data=? WHERE id=?", string(encode(r)), id); e != nil {
		return e
	}
	s.boardCache = boardCache{}
	return nil
}

// Preserve the original transcript and binding as a durable exclusion. A
// detached-only binding can be explicitly re-linked; a removed one cannot.
func (s *Service) removeSynced(a *session) error {
	if !a.Imported || a.Planner || a.Removed || a.checking || a.PendingNative || a.TaskID != "" {
		return stale
	}
	if reason := s.archiveRow(a).Block; reason != "" {
		return errors.New(reason)
	}
	a.disconnect("")
	a.Detached = true
	a.Removed = true
	s.boardCache = boardCache{}
	return s.commit(a, nil)
}

func (s *Service) checkIndex(r nativeRow) (indexRecord, error) {
	key := indexKey(r.info.Agent, r.namespace, r.thread)
	if s.renaming[key] {
		return indexRecord{}, stale
	}
	idx, e := s.indexed(key)
	if e == sql.ErrNoRows {
		return indexRecord{}, nil
	}
	if e != nil || idx.Removed || idx.LocalArchive || idx.SourceArchived || idx.Project != r.project.ID {
		return idx, stale
	}
	return idx, nil
}

// Only idle imported bindings can follow the source. A manual local archive
// remains local. A confirmed Codex dual archive can follow an external restore.
func (s *Service) followArchive(a *session, r indexRecord) error {
	if a == nil || a.LocalArchived || !a.Imported || a.Detached || a.ProjectID != r.Project || a.Profile != r.Profile || a.Program != r.Program || a.checking || a.PendingNative || a.NativeState == "deleted" || a.TaskID != "" || s.archiveRow(a).Block != "" {
		return nil
	}
	if r.SourceArchived {
		if a.Archived {
			return nil
		}
		a.disconnect("原端已归档，保留本地历史")
		a.Archived, a.SourceArchived = true, true
		a.NativeState, a.NativeReason = "archived", ""
	} else if r.SourceActive && (a.SourceArchived || a.NativeState == "archived") {
		a.Archived, a.SourceArchived = false, false
		a.NativeState, a.NativeReason = "available", ""
		a.Notice = ""
	} else {
		return nil
	}
	return s.commit(a, nil)
}
