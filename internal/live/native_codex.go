package live

import (
	"argus.local/desktop/internal/agent"
	"context"
	"errors"
	"time"
)

func init() { nativeSources["codex"] = codexHistory }

type codexRecord struct {
	ID, Name, Preview, Cwd, Model, ModelProvider, ParentThreadID string
	UpdatedAt                                                    int64
	Status                                                       struct{ Type string }
	Turns                                                        []turn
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
	err := errors.New("无法连接 Codex 原生历史，请检查登录与 CLI 能力")
	withCodex(ctx, i.Path, scope[0].Directory, func(hello result, call codexRPC) {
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
		params := object{"limit": 100, "modelProviders": []string{}, "sourceKinds": []string{"cli", "vscode", "appServer", "exec"}, "currentAccountOnly": true}
		seen := map[string]bool{}
		for {
			var page struct {
				Data       []codexRecord
				NextCursor string
			}
			if !call("list", "thread/list", params, &page) {
				return
			}
			for _, t := range page.Data {
				if t.ID == "" || target != "" && target != t.ID || t.ParentThreadID != "" || t.Status.Type == "active" {
					continue
				}
				p, ok := projectFor(scope, t.Cwd)
				if !ok {
					continue
				}
				title := t.Name
				if title == "" {
					title = t.Preview
				}
				r := nativeRow{thread: t.ID, project: p, title: title, updated: time.Unix(t.UpdatedAt, 0).Local().Format("2006-01-02 15:04"), namespace: account.id, profile: a.Profile, provider: t.ModelProvider, model: t.Model, coverage: "full"}
				if target != "" {
					var data struct{ Thread codexRecord }
					if !call("read", "thread/read", object{"threadId": target, "includeTurns": !i.Features.Pagination}, &data) {
						return
					}
					x := data.Thread
					if x.ID != target || !samePath(x.Cwd, p.Directory) || x.ModelProvider != t.ModelProvider || x.Status.Type == "active" {
						return
					}
					if i.Features.Pagination {
						a.Thread = target
						cursor := ""
						visited := map[string]bool{}
						for {
							var chunk result
							if visited[cursor] || !call("page", "thread/turns/list", a.page(cursor).params, &chunk) {
								return
							}
							visited[cursor] = true
							if _, _, why = a.history(chunk.Data, chunk.NextCursor); why != "" {
								err = errors.New(why)
								return
							}
							cursor = chunk.NextCursor
							if cursor == "" {
								break
							}
						}
					} else if _, _, why = a.history(x.Turns, ""); why != "" {
						err = errors.New(why)
						return
					}
					r.items = a.Items
					rows = append(rows, r)
					err = nil
					return
				}
				rows = append(rows, r)
			}
			if page.NextCursor == "" {
				err = nil
				return
			}
			if seen[page.NextCursor] {
				return
			}
			seen[page.NextCursor] = true
			params["cursor"] = page.NextCursor
		}
	})
	return rows, err
}
