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

// Discovery only. An existing binding is resolved by ID in lookupZSession.
const zCatalogSession = `task_type='interactive' AND time_deleted IS NULL
 AND parent_id IS NULL AND workspace_id IS NULL AND revert IS NULL`

// These messages cross the UI boundary. Do not include raw protocol
// errors, runtime IDs, command lines or credential parameters.
type zNotice string

func (n zNotice) Error() string { return string(n) }

const (
	errZLocal      zNotice = "Argus 正在处理同一 ZCode 会话，请等当前任务结束后重试"
	errZBusy       zNotice = "其他 ZCode 进程仍持有此会话，请在原端释放该会话后重试"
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
		f := &zCheckFailure{step: "database.stat", source: "os", kind: "missing", notice: "未找到 ZCode 原生会话库，请核对桌面版数据目录"}
		if path := i.dbPath(); filepath.IsAbs(path) && !strings.HasPrefix(path, `\\`) {
			if _, err := os.Lstat(path); err != nil {
				f.code = zSystemCode(err)
				if !errors.Is(err, os.ErrNotExist) {
					f.kind, f.notice = "read", "无法访问 ZCode 原生会话库，请核对桌面版数据目录和读取权限"
				}
			}
		}
		return f
	}
	err := readNativeDB(ctx, i.dbPath(), fn)
	if err != nil && !isZNotice(err) {
		return zDBFailure(ctx, "database.open", err)
	}
	return err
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
	var tasks map[string]desktopTask
	if target == "" {
		tasks = i.taskIndex(ctx, "")
	}
	e = i.readDB(ctx, func(tx *sql.Tx) error {
		if target != "" {
			r, err := i.linkedRow(ctx, tx, scope, target)
			if err != nil {
				return err
			}
			out = []nativeRow{r}
			return nil
		}
		q := "SELECT id,coalesce(nullif(path,''),directory),coalesce(title,''),time_updated,time_archived IS NOT NULL FROM session WHERE " + zCatalogSession
		if scope != nil {
			q += " AND time_archived IS NULL"
		}
		rows, e := tx.QueryContext(ctx, q+" ORDER BY time_updated DESC,id")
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
			known, desktopArchived := tasks[id].status(dir)
			if scope != nil && desktopArchived {
				continue
			}
			out = append(out, nativeRow{archiveKnown: archived || known, archived: archived || desktopArchived, thread: id, title: title, project: project, namespace: space, profile: space, coverage: "full", updated: time.UnixMilli(updated).Local().Format(time.RFC3339Nano)})
		}
		return rows.Err()
	})
	if e != nil {
		return nil, e
	}
	return out, nil
}

func zReadDialogue(ctx context.Context, tx *sql.Tx, r *nativeRow, revert string) error {
	active, err := zActiveMessages(ctx, tx, r.thread, revert)
	if err != nil {
		return err
	}
	r.zBranch = active != nil
	rows, e := tx.QueryContext(ctx, `SELECT m.id,m.data,p.data FROM message m JOIN part p ON p.message_id=m.id AND p.session_id=m.session_id
 WHERE m.session_id=? AND json_extract(p.data,'$.type')='text' ORDER BY m.sequence IS NULL,m.sequence,m.time_created,m.rowid,p.sequence IS NULL,p.sequence,p.time_created,p.id`, r.thread)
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
		if active != nil && !active[id] {
			continue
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
			return errZDialogue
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
			return errZDialogue
		}
		model = choice.ModelSelection
	} else if e != sql.ErrNoRows {
		return e
	}
	r.model, r.provider = model.id(), model.ProviderID
	if r.model == "" || len(r.items) == 0 {
		return errZDialogue
	}
	return nil
}

// Before resume (own == 0), a durable admitted input alone does not
// establish ownership. Only the native resume operation can reconcile it.
// On the sending connection (own > 0), require the queue to be settled.
func (i zDesktop) checkSession(ctx context.Context, thread, dir string, own int, prior []Item) error {
	return i.readDB(ctx, func(tx *sql.Tx) error {
		link, e := i.lookupZSession(ctx, tx, thread, []Project{{Directory: dir}})
		if e != nil {
			return e
		}
		rows, e := tx.QueryContext(ctx, "SELECT process_id FROM session_runtime_presence WHERE session_id=?", thread)
		if e != nil {
			return zDBFailure(ctx, "presence.query", e)
		}
		defer rows.Close()
		for rows.Next() {
			var pid int
			if err := rows.Scan(&pid); err != nil || pid <= 0 || uint64(pid) > 1<<32-1 {
				return zDBFailure(ctx, "presence.pid", err)
			}
			if pid == own {
				continue
			}
			if err := checkZProcess(pid); err != nil {
				return err
			}
		}
		if err := rows.Err(); err != nil {
			return zDBFailure(ctx, "presence.rows", err)
		}
		if own > 0 {
			var held bool
			if err := tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM session_input WHERE session_id=? AND status='admitted')", thread).Scan(&held); err != nil {
				return zDBFailure(ctx, "input.query", err)
			}
			if held {
				return errZPending
			}
		}
		if prior != nil {
			r := nativeRow{thread: thread}
			if e = zReadDialogue(ctx, tx, &r, link.revert); e != nil {
				if !isZNotice(e) {
					return zDBFailure(ctx, "history.read", e)
				}
				return e
			}
			if len(prior) != len(r.items) {
				return errZChanged
			}
			for j, it := range prior {
				if !sameZIdentity(it, r.items[j]) || !sameMessage(it, r.items[j]) {
					return errZChanged
				}
			}
		}
		return nil
	})
}

// Imported records have native message IDs. Locally generated turns may
// instead carry a turn ID, so those retain the ordinary transcript check.
func sameZIdentity(a, b Item) bool {
	return !strings.HasPrefix(a.ID, "z/") || a.ID == b.ID
}
