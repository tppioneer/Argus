package live

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"time"
)

// The transport's only stdout reader routes these replies. Never allow the
// renderer to select a method or pass arbitrary JSON to the running process.
type readQuery struct {
	id       string
	method   string
	params   object
	response chan frame
}

func (l *link) query(ctx context.Context, method string, params object, out any) bool {
	q := &readQuery{uid(), method, params, make(chan frame, 1)}
	select {
	case l.probes <- q:
	case <-ctx.Done():
		return false
	case <-l.stopped:
		return false
	}
	select {
	case f := <-q.response:
		return len(f.Error) == 0 && json.Unmarshal(f.Result, out) == nil
	case <-ctx.Done():
		select {
		case l.probes <- &readQuery{id: q.id}:
		case <-l.stopped:
		case <-time.After(time.Second):
		}
	case <-l.stopped:
	}
	return false
}

// Membership must be checked under the current account when acquiring a
// connection. An ID alone is not evidence of ownership.
func accountThreads() object {
	return object{"limit": 100, "modelProviders": []string{}, "sourceKinds": []string{"cli", "vscode", "appServer", "exec"}, "currentAccountOnly": true}
}

type threadRecovery struct {
	home, path, origin string
	auth, exe          os.FileInfo
	proof              rolloutProof
	seen               map[string]bool
	buffer             *session
}

func (r *threadRecovery) matches(t codexRecord, s Session) bool {
	return t.ID == s.Thread && t.ProjectID == r.origin && t.ModelProvider == s.Provider && t.ParentThreadID == "" && samePath(t.Cwd, s.Directory) && t.Status.Type != "active" && (t.Model == "" || s.Model == "" || s.Model == t.Model)
}

func (a *session) findBoundThread(c action, raw json.RawMessage) (action, bool, string) {
	r := a.link.recovery
	var page struct {
		Data       []codexRecord
		NextCursor string
	}
	if json.Unmarshal(raw, &page) == nil {
		for _, t := range page.Data {
			if t.ID != a.Thread {
				continue
			}
			r.origin = t.ProjectID
			if a.CodexProject != "" && a.CodexProject != r.origin || !r.matches(t, a.Session) {
				return action{}, true, "原会话归属、状态或模型已变化，请先刷新原会话"
			}
			return action{"thread/read", "", object{"threadId": a.Thread, "includeTurns": false}}, false, ""
		}
		if next := page.NextCursor; next != "" && !r.seen[next] {
			r.seen[next] = true
			c.params["cursor"] = next
			return c, false, ""
		}
	}
	return action{}, true, "当前账号下无法核对原生会话，请确认会话来源"
}

// Reconcile from one complete, staged resume pass. Never overwrite the old
// transcript or release a waiting send while earlier pages are unverified.
func (a *session) acceptHistory(turns []turn, cursor string) (action, bool, string) {
	if a.link == nil || a.link.recovery == nil {
		return a.history(turns, cursor)
	}
	r := a.link.recovery
	if r.buffer == nil {
		r.buffer = newSession()
		r.buffer.Thread = a.Thread
	}
	if cursor != "" {
		if r.seen["turn:"+cursor] {
			return action{}, true, "无法核对原生历史分页"
		}
		r.seen["turn:"+cursor] = true
	}
	next, _, why := r.buffer.history(turns, cursor)
	if why != "" || cursor != "" {
		return next, false, why
	}
	prior, actual := dialogue(a.Items), dialogue(r.buffer.Items)
	r.buffer = nil
	if !prefixMatches(prior, actual) {
		return action{}, true, "原端历史有变化，请核对来源，已保留原记录"
	}
	for _, it := range actual[len(prior):] {
		a.put(it)
	}
	a.CodexProject = r.origin
	a.State = "ready"
	a.NativeState, a.NativeReason = "available", ""
	a.Notice = "已核对原线程，未重发消息"
	if len(actual) > len(prior) {
		a.observation = turnObservation{}
		a.Notice = "原会话有新消息，请先阅读"
		a.link.added = true
	}
	return action{}, true, ""
}

func prefixMatches(prior, next []Item) bool {
	if len(next) < len(prior) {
		return false
	}
	for j, it := range prior {
		if !sameMessage(it, next[j]) {
			return false
		}
	}
	return true
}

func sameStamp(a, b os.FileInfo) bool {
	return a != nil && b != nil && a.Size() == b.Size() && a.ModTime().Equal(b.ModTime()) && os.SameFile(a, b)
}

func (s *Service) verifyConnectedCodex(a *session, path *string) (bool, error) {
	s.mu.Lock()
	l := a.link
	if l == nil || l.recovery == nil || a.State != "ready" || a.ExecutionID != "" {
		s.mu.Unlock()
		return false, stale
	}
	r := l.recovery
	current, seq := a.Session, a.seq
	items := dialogue(a.Items)
	s.mu.Unlock()

	info, e := s.InspectAgent("codex", current.Program, false)
	if e != nil || !info.Usable() || info.Version != current.Version || !info.Features.Resume || !info.Features.ReadOnly {
		return false, stale
	}
	exe, err := os.Stat(current.Program)
	if err != nil || !sameStamp(exe, r.exe) {
		return false, errors.New("安装已变化，请断开后重新连接")
	}
	auth, err := os.Stat(filepath.Join(r.home, "auth.json"))
	if !(os.IsNotExist(err) && r.auth == nil) && !sameStamp(auth, r.auth) {
		return false, errors.New("登录配置已变化，请断开后重新核对账号")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	var account result
	if !l.query(ctx, "account/read", object{"refreshToken": false}, &account) {
		return false, stale
	}
	probe := newSession()
	probe.Profile = current.Profile
	if _, _, why := probe.receive(action{"account/read", current.Namespace, nil}, frame{Result: encode(account)}); why != "" {
		return false, stale
	}
	var metadata struct{ Thread codexRecord }
	if !l.query(ctx, "thread/read", object{"threadId": current.Thread, "includeTurns": false}, &metadata) || !r.matches(metadata.Thread, current) || metadata.Thread.Path != r.path {
		return false, stale
	}
	*path = "prefix"
	if !r.verifyRollout(current, items, func() bool {
		*path = "compaction"
		// The on-disk projection must match independently, even if this
		// process has a stale in-memory view of the thread.
		if !info.Features.Pagination {
			return false
		}
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()
		history := newSession()
		history.Thread = current.Thread
		seen := map[string]bool{}
		for cursor := ""; !seen[cursor]; {
			seen[cursor] = true
			var page result
			if !l.query(ctx, "thread/turns/list", history.page(cursor).params, &page) {
				return false
			}
			if _, _, why := history.history(page.Data, page.NextCursor); why != "" {
				return false
			}
			cursor = page.NextCursor
			if cursor == "" {
				actual := dialogue(history.Items)
				if len(actual) != len(items) || !prefixMatches(items, actual) {
					return false
				}
				for j, it := range actual {
					if it.Turn != items[j].Turn {
						return false
					}
				}
				return true
			}
		}
		return false
	}) {
		return false, nil
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if a.link != l || a.seq != seq || a.State != "ready" {
		return false, stale
	}
	return true, nil
}
