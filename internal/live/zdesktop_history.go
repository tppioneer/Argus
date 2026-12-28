package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// Only top-level local sessions with a complete, unreverted transcript
// can participate in bidirectional handoff.
const zCatalogSession = `task_type='interactive' AND time_deleted IS NULL
 AND parent_id IS NULL AND workspace_id IS NULL AND revert IS NULL`
const zLocalSession = zCatalogSession + " AND time_archived IS NULL"

// These messages cross the UI boundary. Do not include raw protocol
// errors, runtime IDs, command lines or credential parameters.
type zNotice string

func (n zNotice) Error() string { return string(n) }

const (
	errZLocal      zNotice = "Argus 正在处理同一 ZCode 会话，请等当前任务结束后重试"
	errZBusy       zNotice = "其他 ZCode 进程仍持有此会话，请在原端释放该会话后重试"
	errZOwner      zNotice = "无法核实 ZCode 会话的持有进程，请检查进程状态和访问权限后重试"
	errZPending    zNotice = "ZCode 恢复后仍有待处理输入，请先在原端核对消息队列"
	errZActive     zNotice = "ZCode 原会话仍有执行中或待处理的任务，请在原端核对后继续"
	errZChanged    zNotice = "原会话已更新，请同步并核对最新消息后再发送"
	errZCredential zNotice = "ZCode 报告凭据服务不可用。请在桌面版核对当前模型或 MCP 授权，Argus 无法代为访问桌面凭据"
)

func isZNotice(err error) bool {
	var notice zNotice
	return errors.As(err, &notice)
}

func (i zDesktop) dbPath() string { return filepath.Join(i.base, ".zcode", "cli", "db", "db.sqlite") }

// Keep the WAL visible while reading a single consistent snapshot. Argus
// does not migrate, repair or insert rows in a ZCode database.
func (i zDesktop) readDB(ctx context.Context, fn func(*sql.Tx) error) error {
	if !regularProgram(i.dbPath()) {
		return errors.New("未找到 ZCode 原生会话库")
	}
	return readNativeDB(ctx, i.dbPath(), fn)
}
func readNativeDB(ctx context.Context, file string, fn func(*sql.Tx) error) error {
	path := filepath.ToSlash(file)
	if !strings.HasPrefix(path, "/") {
		path = "/" + path
	}
	u := url.URL{Scheme: "file", Path: path, RawQuery: "mode=ro&_pragma=query_only(1)&_pragma=busy_timeout(1500)"}
	db, e := sql.Open("sqlite", u.String())
	if e != nil {
		return e
	}
	defer db.Close()
	tx, e := db.BeginTx(ctx, &sql.TxOptions{ReadOnly: true})
	if e != nil {
		return e
	}
	defer tx.Rollback()
	return fn(tx)
}
func zDesktopRows(ctx context.Context, info agent.Installation, scope []Project, target string) ([]nativeRow, error) {
	i, e := zDesktopProfile(info.Path)
	if e != nil {
		return nil, e
	}
	if _, e = os.Stat(i.dbPath()); os.IsNotExist(e) && target == "" {
		return []nativeRow{}, nil
	}
	space := i.space()
	var out []nativeRow
	e = i.readDB(ctx, func(tx *sql.Tx) error {
		q := "SELECT id,coalesce(nullif(path,''),directory),coalesce(title,''),time_updated,time_archived IS NOT NULL FROM session WHERE " + zCatalogSession
		if scope != nil || target != "" {
			q += " AND time_archived IS NULL"
		}
		var args []any
		if target != "" {
			q += " AND id=?"
			args = append(args, target)
		}
		rows, e := tx.QueryContext(ctx, q+" ORDER BY time_updated DESC,id", args...)
		if e != nil {
			return e
		}
		defer rows.Close()
		for rows.Next() {
			var id, dir, title string
			var updated int64
			var archived bool
			if e = rows.Scan(&id, &dir, &title, &updated, &archived); e != nil {
				return e
			}
			if !localPath(dir) || id == "" {
				continue
			}
			project := Project{Directory: dir}
			if scope != nil {
				for _, p := range scope {
					if samePath(dir, p.Directory) {
						project = p
						break
					}
				}
				if project.ID == "" {
					continue
				}
			}
			out = append(out, nativeRow{archiveKnown: true, archived: archived, thread: id, title: title, project: project, namespace: space, profile: space, coverage: "full", updated: time.UnixMilli(updated).Local().Format(time.RFC3339Nano)})
		}
		if e = rows.Err(); e != nil {
			return e
		}
		if target != "" && len(out) == 1 {
			return zReadDialogue(ctx, tx, &out[0])
		}
		return nil
	})
	if e != nil {
		return nil, errors.New("无法读取 ZCode 原生会话，请确认桌面数据目录及版本")
	}
	return out, nil
}

func zReadDialogue(ctx context.Context, tx *sql.Tx, r *nativeRow) error {
	rows, e := tx.QueryContext(ctx, `SELECT m.id,m.data,p.data FROM message m JOIN part p ON p.message_id=m.id AND p.session_id=m.session_id
 WHERE m.session_id=? AND json_extract(p.data,'$.type')='text' ORDER BY m.sequence,p.sequence`, r.thread)
	if e != nil {
		return e
	}
	defer rows.Close()
	var model zModel
	for rows.Next() {
		var id string
		var meta, body []byte
		if e = rows.Scan(&id, &meta, &body); e != nil {
			return e
		}
		var msg struct {
			Role           string
			ModelSelection zModel
			Semantics      struct{ UIVisibility string }
			Metadata       struct{ Visibility string }
		}
		var part struct {
			Text               string
			Synthetic, Ignored bool
		}
		if json.Unmarshal(meta, &msg) != nil || json.Unmarshal(body, &part) != nil {
			return stale
		}
		if msg.Role != "user" && msg.Role != "assistant" || msg.Semantics.UIVisibility == "hidden" || msg.Metadata.Visibility == "model-only" || part.Synthetic || part.Ignored || part.Text == "" {
			continue
		}
		if msg.ModelSelection.id() != "" {
			model = msg.ModelSelection
		}
		n := len(r.items)
		if n > 0 && r.items[n-1].Native == id {
			r.items[n-1].Text += part.Text
			continue
		}
		r.items = append(r.items, Item{ID: "z/" + id, Native: id, Role: msg.Role, Text: part.Text, State: "complete", Model: msg.ModelSelection.id()})
	}
	if e = rows.Err(); e != nil {
		return e
	}
	var entry []byte
	e = tx.QueryRowContext(ctx, "SELECT data FROM session_entry WHERE session_id=? AND type='runtime/model_selection' ORDER BY time_updated DESC,id DESC LIMIT 1", r.thread).Scan(&entry)
	if e == nil {
		var choice struct{ ModelSelection zModel }
		if json.Unmarshal(entry, &choice) != nil {
			return stale
		}
		model = choice.ModelSelection
	} else if e != sql.ErrNoRows {
		return e
	}
	r.model, r.provider = model.id(), model.ProviderID
	if r.model == "" || len(r.items) == 0 {
		return stale
	}
	return nil
}

// Before resume (own == 0), a durable admitted input alone does not
// establish ownership. Only the native resume operation can reconcile it.
// On the sending connection (own > 0), require the queue to be settled.
func (i zDesktop) checkSession(ctx context.Context, thread, dir string, own int, prior []Item) error {
	return i.readDB(ctx, func(tx *sql.Tx) error {
		var path string
		var held bool
		e := tx.QueryRowContext(ctx, `SELECT coalesce(nullif(path,''),directory),EXISTS(SELECT 1 FROM session_input WHERE session_id=session.id AND status='admitted')
 FROM session WHERE id=? AND `+zLocalSession, thread).Scan(&path, &held)
		if e != nil || !samePath(path, dir) {
			return stale
		}
		rows, e := tx.QueryContext(ctx, "SELECT process_id FROM session_runtime_presence WHERE session_id=?", thread)
		if e != nil {
			return errZOwner
		}
		defer rows.Close()
		for rows.Next() {
			var pid int
			if rows.Scan(&pid) != nil || pid <= 0 || uint64(pid) > 1<<32-1 {
				return errZOwner
			}
			if pid == own {
				continue
			}
			if err := checkZProcess(pid); err != nil {
				return err
			}
		}
		if rows.Err() != nil {
			return errZOwner
		}
		if own > 0 && held {
			return errZPending
		}
		if prior != nil {
			r := nativeRow{thread: thread}
			if e = zReadDialogue(ctx, tx, &r); e != nil {
				return e
			}
			if len(prior) != len(r.items) {
				return errZChanged
			}
			for j, it := range prior {
				if !sameMessage(it, r.items[j]) {
					return errZChanged
				}
			}
		}
		return nil
	})
}
