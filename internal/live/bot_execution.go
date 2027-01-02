package live

import (
	"database/sql"
	"errors"
	"slices"

	"argus.local/desktop/internal/agent"
)

// The program path is resolved by the host. An empty Agent follows the
// controller's installation, never its model or permissions.
type WorkerBinding struct {
	Agent, Program, Policy, Fixed string
}
type ExecutionChange struct {
	Execution                *ExecutionPolicy
	TrustKey                 string
	RequestID, BotID         string
	Revision, PolicyRevision int
	HostModel                string
	Binding                  *WorkerBinding
	Pools                    map[string][]string
	Limit                    int
	PreviewKey               string
}
type ExecutionPreview struct {
	TrustKey       string
	Bot            ProjectBot
	Scope          *WorkScope
	PolicyRevision int
}

func (b ProjectBot) defaultExecutor() (string, string) {
	if b.Binding.Agent != "" {
		return b.Binding.Agent, b.Binding.Program
	}
	return b.hostID(), b.Program
}
func (s *Service) resolveBinding(b *ProjectBot) error {
	w := &b.Binding
	if w.Agent == "" {
		w.Program = ""
	} else {
		all, e := s.executionOptions(w.Agent)
		if e != nil {
			return e
		}
		path := ""
		for _, i := range all {
			if i.Agent == w.Agent && (w.Program == "" || w.Program == i.Path) {
				path = i.Path
				break
			}
		}
		if path == "" {
			return errors.New("请重新选择已接入的执行 Agent")
		}
		w.Program = path
	}
	id, path := b.defaultExecutor()
	if !channelFor(id).bot.worker {
		return errBotModels
	}
	switch w.Policy {
	case "": // pre-existing defaults
	case "inherit":
		w.Fixed = ""
		delete(b.WorkerPools, productID(id))
	case "fixed", "rotate":
		models, e := s.BotModelChoices(id, path)
		if e != nil {
			return e
		}
		selected := b.WorkerPools[productID(id)]
		if w.Policy == "fixed" {
			selected = []string{w.Fixed}
			delete(b.WorkerPools, productID(id))
		} else {
			w.Fixed = ""
		}
		if len(selected) == 0 {
			return errBotModels
		}
		for _, m := range selected {
			if !slices.Contains(models, m) {
				return errBotModels
			}
		}
	default:
		return errBotModels
	}
	if b.HostModel != "" {
		m, e := s.BotModelChoices(b.hostID(), b.Program)
		if e != nil {
			return e
		}
		if !slices.Contains(m, b.HostModel) {
			return errBotModels
		}
	}
	if w.Policy != "" {
		selected := b.WorkerPools[productID(id)]
		b.WorkerPools = nil
		if w.Policy == "rotate" {
			b.WorkerPools = map[string][]string{productID(id): selected}
		}
	}
	return b.validateModels()
}
func (s *Service) GetBotExecution(id string) (ExecutionPreview, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return ExecutionPreview{}, unavailable
	}
	b, e := s.bot(id)
	if e != nil {
		return ExecutionPreview{}, e
	}
	return executionView(s.db, b)
}
func executionView(db dbReader, b ProjectBot) (ExecutionPreview, error) {
	out := ExecutionPreview{Bot: b}
	v, e := workView(db, b.ID)
	if e == sql.ErrNoRows {
		return out, nil
	}
	if e != nil {
		return out, e
	}
	out.PolicyRevision = v.Revision
	if v.State != "revoked" {
		out.Scope = &v.Scope
	}
	return out, nil
}
func (s *Service) PreviewBotExecution(r ExecutionChange) (ExecutionPreview, error) {
	v, e := s.GetBotExecution(r.BotID)
	if e != nil || r.RequestID == "" || v.Bot.Revision != r.Revision || r.PolicyRevision != v.PolicyRevision {
		return ExecutionPreview{}, stale
	}
	priorPolicy := v.Bot.Execution.Trust
	old := workRecipient(v.Bot)
	prior := policyDigest(v.Bot.Execution)
	b := &v.Bot
	b.HostModel = r.HostModel
	if r.Binding != nil {
		if r.Limit < 1 || r.Limit > 8 {
			return ExecutionPreview{}, stale
		}
		b.Binding, b.WorkerPools, b.Limit = *r.Binding, r.Pools, r.Limit
	}
	if e = s.resolveBinding(b); e != nil {
		return ExecutionPreview{}, e
	}
	if e = s.preparePolicy(&v, r); e != nil {
		return ExecutionPreview{}, e
	}
	needsScope := old != workRecipient(*b) || priorPolicy != b.Execution.Trust || prior != policyDigest(b.Execution)
	if v.Scope != nil {
		pref, err := s.Preferences()
		if err != nil {
			return ExecutionPreview{}, err
		}
		route := b.routing(v.Scope.Worker, v.Scope.Program)
		route.inherit(pref)
		needsScope = needsScope || v.Scope.Recipient != old || digest(encode(route)) != digest(encode(v.Scope.Routing))
	}
	if v.Scope != nil && needsScope {
		next, err := s.PreviewBotWork(*b, v.Scope.WorkConfig)
		if err != nil {
			return ExecutionPreview{}, err
		}
		v.Scope = &next
	} else {
		v.Scope = nil
	}
	return v, nil
}
func (s *Service) ApplyBotExecution(r ExecutionChange) (ProjectBot, error) {
	out, e := s.PreviewBotExecution(r)
	if e != nil {
		return ProjectBot{}, e
	}
	if out.TrustKey != r.TrustKey {
		return ProjectBot{}, errors.New("请先核对项目并确认自主执行权限")
	}
	b := out.Bot
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return ProjectBot{}, unavailable
	}
	tx, e := s.db.Begin()
	if e != nil {
		return ProjectBot{}, e
	}
	defer tx.Rollback()
	v, err := workView(tx, b.ID)
	if err != nil && err != sql.ErrNoRows {
		return ProjectBot{}, err
	}
	if v.Revision != r.PolicyRevision {
		return ProjectBot{}, stale
	}
	if out.Scope != nil {
		if v.Checking || r.PreviewKey == "" || out.Scope.Key != r.PreviewKey {
			return ProjectBot{}, toolChanged
		}
		if e = storeWork(tx, b.ID, v.Topic, v.Revision+1, *out.Scope); e != nil {
			return ProjectBot{}, e
		}
		if v.State == "paused" {
			if _, e = tx.Exec("UPDATE bot_policies SET state='paused' WHERE bot=?", b.ID); e != nil {
				return ProjectBot{}, e
			}
		}
	} else if r.PreviewKey != "" {
		return ProjectBot{}, stale
	}
	b.Revision++
	if len(encode(b)) > 64000 {
		return ProjectBot{}, errBotModels
	}
	result, e := tx.Exec("UPDATE project_bots SET revision=?, data=? WHERE id=? AND revision=?", b.Revision, string(encode(b)), b.ID, r.Revision)
	if e != nil {
		return ProjectBot{}, e
	}
	if n, _ := result.RowsAffected(); n != 1 {
		return ProjectBot{}, stale
	}
	if e = tx.Commit(); e != nil {
		return ProjectBot{}, e
	}
	s.stopOldWorkers(b)
	_ = s.db.QueryRow("SELECT board FROM bot_boards WHERE bot=?", b.ID).Scan(&b.BoardID)
	s.wake()
	return b, nil
}

// The task owns a copy, independent of subsequent Bot edits. Enabled models
// are checked again when a worker actually acquires a slot.
type TaskRouting struct {
	Agent, Program, Fixed string
	Models                []string
}

func (b ProjectBot) routing(id, path string) *TaskRouting {
	r := &TaskRouting{Agent: id, Program: path, Models: slices.Clone(b.WorkerPools[productID(id)])}
	if w, p := b.defaultExecutor(); w == id && p == path && b.Binding.Policy == "fixed" {
		r.Fixed = b.Binding.Fixed
		r.Models = nil
	}
	return r
}
func (r *TaskRouting) inherit(pref AgentPreferences) {
	if r.Fixed != "" || len(r.Models) > 0 {
		return
	}
	p := pref.Products[productID(r.Agent)]
	if pref.ModelMode == "fixed" {
		r.Fixed = p.Default
		if r.Fixed == "" && productID(r.Agent) == "opencode" {
			r.Fixed = pref.OpenModel
		}
	} else if len(p.Pool) > 0 {
		r.Models = slices.Clone(p.Pool)
	}
}

func (s *Service) executionOptions(id string) ([]agent.Installation, error) {
	if s.catalog == nil || !channelFor(id).bot.worker {
		return nil, errBotModels
	}
	pref, e := s.Preferences()
	if e != nil {
		return nil, e
	}
	return eligiblePrograms(pref, s.catalog.Preferred(func(key string) bool { return key == id })), nil
}
