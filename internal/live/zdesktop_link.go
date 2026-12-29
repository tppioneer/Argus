package live

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"path/filepath"
	"strings"
	"time"
)

const (
	errZFork      zNotice = "ZCode 回退后已改变原有对话，已保留本地记录。请在 ZCode 核对当前分支"
	errZMissing   zNotice = "当前 ZCode 数据库中未找到原会话，请核对桌面版数据目录"
	errZSource    zNotice = "ZCode 会话来源已变化，请核对原安装和数据目录"
	errZDeleted   zNotice = "原会话已在 ZCode 删除，保留本地历史"
	errZArchived  zNotice = "原会话已在 ZCode 归档，请在原端取消归档后同步项目"
	errZChild     zNotice = "该记录属于 ZCode 子会话，请打开主会话"
	errZTask      zNotice = "该 ZCode 任务不是普通交互会话，请在原端查看"
	errZRemote    zNotice = "该会话绑定了独立的 ZCode 工作区，请在原工作区继续"
	errZDirectory zNotice = "ZCode 原会话的工作目录与当前项目不一致或无法访问，请核对原目录"
	errZRewind    zNotice = "ZCode 会话已回退，无法核实当前分支，请在原端核对历史"
	errZRecord    zNotice = "无法读取 ZCode 原会话记录，请检查桌面版数据库版本及访问权限"
	errZDialogue  zNotice = "无法核实 ZCode 原会话的消息或模型，请在原端检查历史"
	errZIndex     zNotice = "ZCode 本地关联状态已更新，请同步项目并重新打开会话"
	errZSnapshot  zNotice = "ZCode 恢复结果与原线程、工作目录或权限不一致，请核对原会话"
)

// A thread can disappear from discovery without being deleted. Resolve its
// identity in the original store before applying eligibility checks.
type zLinkedSession struct {
	project      Project
	title        string
	updated      int64
	revert       string
	archiveKnown bool
}

func (i zDesktop) lookupZSession(ctx context.Context, tx *sql.Tx, thread string, scope []Project) (zLinkedSession, error) {
	var r zLinkedSession
	var task, parent, workspace, dir, path string
	var deleted, archived bool
	err := tx.QueryRowContext(ctx, `SELECT coalesce(task_type,''),coalesce(parent_id,''),coalesce(workspace_id,''),
 coalesce(directory,''),coalesce(path,''),coalesce(revert,''),time_deleted IS NOT NULL,time_archived IS NOT NULL,
 coalesce(title,''),time_updated FROM session WHERE id=?`, thread).Scan(&task, &parent, &workspace, &dir, &path, &r.revert, &deleted, &archived, &r.title, &r.updated)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return r, errZMissing
	case err != nil:
		return r, zDBFailure(ctx, "session.lookup", err)
	case deleted:
		return r, errZDeleted
	case archived:
		return r, errZArchived
	case parent != "":
		return r, errZChild
	case task != "" && task != "interactive":
		return r, errZTask
	case workspace != "":
		return r, errZRemote
	}
	// path is the native workspace, directory the runtime cwd. A different
	// live cwd must never be silently redirected to the bound project.
	if path == "" {
		path = dir
	}
	path = filepath.Clean(strings.TrimPrefix(path, `\\?\`))
	dir = filepath.Clean(strings.TrimPrefix(dir, `\\?\`))
	if !localPath(path) || !localPath(dir) || !samePath(path, dir) {
		return r, errZDirectory
	}
	for _, p := range scope {
		if samePath(p.Directory, path) {
			known, archived := i.taskIndex(ctx, thread)[thread].status(dir)
			if archived {
				return r, errZArchived
			}
			r.archiveKnown = known
			r.project = p
			return r, nil
		}
	}
	return r, errZDirectory
}

func (i zDesktop) linkedRow(ctx context.Context, tx *sql.Tx, scope []Project, thread string) (nativeRow, error) {
	link, err := i.lookupZSession(ctx, tx, thread, scope)
	if err != nil {
		return nativeRow{}, err
	}
	space := i.space()
	r := nativeRow{archiveKnown: link.archiveKnown, thread: thread, title: link.title, project: link.project, namespace: space, profile: space, coverage: "full", updated: time.UnixMilli(link.updated).Local().Format(time.RFC3339Nano)}
	if err = zReadDialogue(ctx, tx, &r, link.revert); err != nil {
		return nativeRow{}, err
	}
	return r, nil
}

// ZCode's append-only conversation rewind keeps an ordered prefix plus
// messages after a cut. Resolve boundaries against ALL messages, including
// those with no visible text. Never guess a branch from a text match.
func zActiveMessages(ctx context.Context, tx *sql.Tx, thread, revert string) (map[string]bool, error) {
	if revert == "" || strings.TrimSpace(revert) == "null" {
		return nil, nil
	}
	var branch struct {
		Kind, Scope, TargetMessageID, BranchCutAfterMessageID string
		KeptMessageIDs                                        []string
	}
	if json.Unmarshal([]byte(revert), &branch) != nil || branch.Kind != "conversation_rewind" || branch.Scope != "conversation" ||
		branch.TargetMessageID == "" || branch.BranchCutAfterMessageID == "" || branch.KeptMessageIDs == nil {
		return nil, errZRewind
	}
	rows, err := tx.QueryContext(ctx, `SELECT id FROM message WHERE session_id=? ORDER BY sequence IS NULL,sequence,time_created,rowid`, thread)
	if err != nil {
		return nil, errZRecord
	}
	defer rows.Close()
	active := make(map[string]bool)
	kept := branch.KeptMessageIDs
	cut, target := false, false
	for rows.Next() {
		var id string
		if rows.Scan(&id) != nil {
			return nil, errZRecord
		}
		if cut {
			active[id] = true
			continue
		}
		if id == branch.TargetMessageID {
			target = true
		}
		if len(kept) > 0 && kept[0] == id {
			active[id] = true
			kept = kept[1:]
		}
		if id == branch.BranchCutAfterMessageID {
			cut = true
		}
	}
	if rows.Err() != nil {
		return nil, errZRecord
	}
	if !cut || !target || len(kept) > 0 {
		return nil, errZRewind
	}
	return active, nil
}
