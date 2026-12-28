package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"errors"
	"time"
)

func init() { nativeSources["codex"] = codexHistory }

type codexRecord struct {
	ID, Name, Preview, Cwd, Path, Model, ModelProvider, ParentThreadID, ProjectID string
	UpdatedAt                                                                     int64
	Status                                                                        struct{ Type string }
	Turns                                                                         []turn
}

func projectFor(scope []Project, cwd string) (Project, bool) {
	for _, p := range scope {
		if samePath(p.Directory, cwd) {
			return p, true
		}
	}
	return Project{}, false
}
func codexHistory(ctx context.Context, i agent.Installation, scope []Project, target string) ([]nativeRow, error) {
	var rows []nativeRow
	err := withCodexHistory(ctx, i, scope[0], func(call codexRPC, ns, profile string) error {
		var problem string
		err := walkCodex(call, i, scope, ns, profile, listOrigins(call, i.Features.NativeProjects && target == "", scope), func(r nativeRow, reason string) bool {
			if reason != "" || target != "" && target != r.thread {
				return true
			}
			if target != "" {
				if issue := readCodex(call, &r); issue != "" {
					problem = issue
					return false
				}
			}
			rows = append(rows, r)
			return target == ""
		})
		if problem != "" {
			err = errors.New(problem)
		}
		return err
	})
	return rows, err
}
func withCodexHistory(ctx context.Context, i agent.Installation, p Project, use func(codexRPC, string, string) error) error {
	err := errors.New("无法连接 Codex 原生历史，请检查登录与 CLI 能力")
	withCodex(ctx, i.Path, p.Directory, func(hello result, call codexRPC) {
		a := newSession()
		a.Installation = i
		account, _, why := a.receive(action{method: "initialize"}, frame{Result: encode(hello)})
		if why != "" || account.method != "account/read" {
			return
		}
		var reply result
		if !call("account", account.method, account.params, &reply) {
			return
		}
		if _, _, why = a.receive(account, frame{Result: encode(reply)}); why != "" {
			err = errors.New(why)
			return
		}
		err = use(call, account.id, a.Profile)
	})
	return err
}

// The list is scoped to the current account. Read selected threads on the same
// server instead of launching a separate process and relisting for every row.
func walkCodex(call codexRPC, i agent.Installation, scope []Project, ns, profile string, catalog codexCatalog, visit func(nativeRow, string) bool) error {
	return walkCodexState(call, i, scope, ns, profile, catalog, false, visit)
}
func walkCodexState(call codexRPC, i agent.Installation, scope []Project, ns, profile string, catalog codexCatalog, archived bool, visit func(nativeRow, string) bool) error {
	params := accountThreads()
	params["archived"] = archived
	seen := map[string]bool{}
	for {
		var page struct {
			Data       []codexRecord
			NextCursor string
		}
		if !call("list", "thread/list", params, &page) {
			return errors.New("读取 Codex 会话列表失败")
		}
		for _, t := range page.Data {
			if t.ID == "" || t.ParentThreadID != "" {
				continue
			}
			p, ok := projectFor(scope, t.Cwd)
			if scope == nil {
				p, ok = Project{Directory: t.Cwd}, true
			}
			if !ok {
				continue
			}
			title := t.Name
			if title == "" {
				title = t.Preview
			}
			// An ignored filter must never move an active thread to the archive.
			inArchive := (&session{Session: Session{Thread: t.ID}}).isArchivedRollout(t.Path)
			if archived && t.Path != "" && !inArchive || !archived && inArchive {
				continue
			}
			r := nativeRow{archiveKnown: true, archived: archived, sourceID: t.ProjectID, origin: catalog.origin(t.ProjectID), thread: t.ID, project: p, title: title, updated: time.Unix(t.UpdatedAt, 0).Local().Format(time.RFC3339), info: i, namespace: ns, profile: profile, provider: t.ModelProvider, model: t.Model, coverage: "full"}
			reason := ""
			if t.Status.Type == "active" {
				reason = "原线程正在使用"
			}
			if !visit(r, reason) {
				return nil
			}
		}
		if page.NextCursor == "" {
			return nil
		}
		if seen[page.NextCursor] {
			return errors.New("Codex 分页未完成")
		}
		seen[page.NextCursor] = true
		params["cursor"] = page.NextCursor
	}
}

func readCodex(call codexRPC, r *nativeRow) string {
	a := newSession()
	i, p, target := r.info, r.project, r.thread
	a.Installation = i
	a.Thread = target
	var data struct{ Thread codexRecord }
	if !call("read", "thread/read", object{"threadId": target, "includeTurns": !i.Features.Pagination}, &data) {
		return "无法核对线程、消息或占用状态"
	}
	x := data.Thread
	if x.ID != target || x.ProjectID != r.sourceID || !samePath(x.Cwd, p.Directory) || x.ModelProvider != r.provider || x.ParentThreadID != "" || a.isArchivedRollout(x.Path) || x.Status.Type == "active" {
		return "无法核对线程、消息或占用状态"
	}
	if i.Features.Pagination {
		cursor := ""
		visited := map[string]bool{}
		for {
			var chunk result
			if visited[cursor] || !call("page", "thread/turns/list", a.page(cursor).params, &chunk) {
				return "无法核对线程、消息或占用状态"
			}
			visited[cursor] = true
			if _, _, why := a.history(chunk.Data, chunk.NextCursor); why != "" {
				return "无法核对线程、消息或占用状态"
			}
			cursor = chunk.NextCursor
			if cursor == "" {
				break
			}
		}
	} else if _, _, why := a.history(x.Turns, ""); why != "" {
		return "无法核对线程、消息或占用状态"
	}
	r.items = a.Items
	return ""
}
