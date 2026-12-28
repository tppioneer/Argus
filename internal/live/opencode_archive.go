package live

import (
	"context"
	"database/sql"
	"encoding/json"
	"path/filepath"
)

// ACP may omit archived rows. Supplement only threads already indexed from
// this installation, using lifecycle metadata in the default OpenCode store.
// Never load native messages, infer an archive from absence, or create entries.
func (s *Service) openArchiveEvidence(ctx context.Context, program string, rows []nativeRow) []nativeRow {
	data, err := openCodeData()
	if err != nil {
		return rows
	}
	path := filepath.Join(data, "opencode", "opencode.db")
	if !regularProgram(path) {
		return rows
	}
	ns := digest(encode([]string{"opencode", data}))
	positions := map[string]int{}
	for j, r := range rows {
		positions[r.thread] = j
	}
	known := map[string]indexRecord{}
	dataRows, err := s.db.QueryContext(ctx, "SELECT data FROM session_index WHERE json_extract(data,'$.Agent')='opencode-acp'")
	if err != nil {
		return rows
	}
	for dataRows.Next() {
		var raw []byte
		var r indexRecord
		if dataRows.Scan(&raw) == nil && json.Unmarshal(raw, &r) == nil && r.Program == program && r.Namespace == ns && !r.Removed {
			known[r.Thread] = r
		}
	}
	dataRows.Close()
	if len(known) == 0 {
		return rows
	}
	_ = readNativeDB(ctx, path, func(tx *sql.Tx) error {
		stmt, err := tx.PrepareContext(ctx, "SELECT directory,time_archived IS NOT NULL FROM session WHERE id=? AND parent_id IS NULL")
		if err != nil {
			return err
		}
		defer stmt.Close()
		for id, idx := range known {
			if ctx.Err() != nil {
				return ctx.Err()
			}
			j, listed := positions[id]
			if listed && rows[j].archiveKnown {
				continue
			}
			var dir string
			var archived bool
			if stmt.QueryRowContext(ctx, id).Scan(&dir, &archived) != nil {
				continue
			}
			if listed {
				if samePath(dir, rows[j].project.Directory) {
					rows[j].archiveKnown = true
					rows[j].archived = archived
				}
			} else if archived {
				rows = append(rows, nativeRow{namespace: ns, profile: ns, thread: id, project: Project{Directory: dir}, title: idx.Title, archiveKnown: true, archived: true})
			}
		}
		return nil
	})
	return rows
}
