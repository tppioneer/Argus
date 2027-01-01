package live

import (
	"database/sql"
	"encoding/json"
)

type codexGroupReply struct {
	Project struct {
		ID, Name string
		Roots    []json.RawMessage
		Metadata struct{ ArgusBot string }
	}
}

func (s *Service) codexGroupRequest(a Session) (botGroup, action) {
	b, e := s.bot(a.BotOwner)
	if e != nil || !b.NativeGroup || a.Profile == "" {
		return botGroup{}, action{}
	}
	g := botGroup{bot: b.ID, agent: "codex", scope: a.Profile, kind: "project", name: "Argus Bot · " + b.Name}
	switch s.findGroup(&g) {
	case nil:
		return g, action{method: "project/read", params: object{"projectId": g.id}}
	case sql.ErrNoRows:
		return g, action{method: "project/create", params: object{"name": g.name, "roots": []object{}, "metadata": object{"argusBot": g.marker()}, "idempotencyKey": g.marker()}}
	}
	return g, action{}
}
func (s *Service) confirmCodexGroup(g *botGroup, r codexGroupReply) bool {
	p := r.Project
	if p.ID == "" || g.id != "" && p.ID != g.id || p.Metadata.ArgusBot != g.marker() || p.Roots == nil || len(p.Roots) != 0 {
		return false
	}
	g.id, g.name = p.ID, p.Name
	return s.rememberGroup(*g) == nil
}

// Pause only new thread creation. Resume is always driven by the original
// thread and cwd, including when the owner subsequently moves it in Codex.
type codexGroupStart struct {
	start action
	group botGroup
}

func (w *codexGroupStart) receive(s *Service, a *session, c action, f frame) (action, bool, string) {
	if c.method == "project/read" || c.method == "project/create" {
		next := w.start
		var reply codexGroupReply
		if len(f.Error) == 0 && json.Unmarshal(f.Result, &reply) == nil && s.confirmCodexGroup(&w.group, reply) {
			next.params["projectId"] = w.group.id
			a.GroupContainer = w.group.id
		} else {
			a.GroupState = "pending"
		}
		*w = codexGroupStart{}
		return next, true, ""
	}
	next, changed, why := a.receive(c, f)
	if why == "" && next.method == "thread/start" && a.BotOwner != "" && a.GroupEnabled && a.Installation.Features.BotProjects && a.Thread == "" {
		g, req := s.codexGroupRequest(a.Session)
		if req.method != "" {
			w.start, w.group = next, g
			a.GroupScope = g.scope
			return req, true, ""
		}
	}
	return next, changed, why
}
