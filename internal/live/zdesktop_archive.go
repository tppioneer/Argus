package live

import (
	"context"
	"database/sql"
	"path/filepath"
	"strings"
)

// A NULL CLI timestamp alone cannot prove that a desktop task was restored.
// Read only metadata from the sibling index, once per scan (or by bound ID).
type desktopTask struct {
	directory string
	archived  bool
}

func (i zDesktop) taskIndex(ctx context.Context, id string) map[string]desktopTask {
	file := filepath.Join(i.base, ".zcode", "v2", "tasks-index.sqlite")
	if !regularProgram(file) {
		return nil
	}
	tasks := map[string]desktopTask{}
	err := readNativeDB(ctx, file, func(tx *sql.Tx) error {
		var column string
		// Only interpolate a fixed identifier, never a name returned by the database.
		for _, name := range []string{"working_directory", "working_dir", "work_dir", "workdir", "cwd", "workspace_path", "workspace_dir", "workspace_directory", "project_path", "project_dir", "directory", "workspace", "path"} {
			var exists bool
			if e := tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM pragma_table_info('tasks') WHERE lower(name)=?)", name).Scan(&exists); e != nil {
				return e
			}
			if exists {
				column = name
				break
			}
		}
		if column == "" {
			return nil
		}
		q := "SELECT task_id," + column + ",archived FROM tasks"
		var args []any
		if id != "" {
			q += " WHERE task_id=?"
			args = append(args, id)
		}
		rows, e := tx.QueryContext(ctx, q, args...)
		if e != nil {
			return e
		}
		defer rows.Close()
		for rows.Next() {
			var key, dir sql.NullString
			var archived sql.NullInt64
			if e = rows.Scan(&key, &dir, &archived); e != nil {
				return e
			}
			dir.String = strings.TrimPrefix(dir.String, `\\?\`)
			if _, duplicate := tasks[key.String]; duplicate || !archived.Valid || (archived.Int64 != 0 && archived.Int64 != 1) || !localPath(dir.String) {
				tasks[key.String] = desktopTask{}
				continue
			}
			tasks[key.String] = desktopTask{dir.String, archived.Int64 == 1}
		}
		return rows.Err()
	})
	if err != nil {
		return nil
	}
	return tasks
}

func (t desktopTask) status(dir string) (known, archived bool) {
	if !samePath(t.directory, dir) {
		return false, false
	}
	return true, t.archived
}
