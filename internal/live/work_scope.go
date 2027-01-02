package live

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"time"
)

// The name is display-only. Bind to the native installation, source, catalog,
// project, recipient and destination before accepting a standing mandate.
type WorkConfig struct {
	Server, Source, Branch, Instruction, Level string
	Minutes                                    int
}
type WorkScope struct {
	WorkerModels []string
	Concurrency  int
	Routing      *TaskRouting `json:",omitempty"`
	WorkConfig
	Key, Recipient, Account, Catalog, Repository, Remote, Origin, Agent, Model, Worker, Program string
	Readers                                                                                     []string
	Reply, Readback                                                                             string
}
type WorkLog struct {
	Started, Finished int64
	State, Detail     string
}
type WorkView struct {
	Scope        WorkScope
	Topic, State string
	Revision     int
	Due          int64
	Checking     bool
	History      []WorkLog
}

func catalogIdentity(src botSource, peer *botPeer) (string, []string, string, string) {
	var reads []string
	var reply, back string
	var names []string
	for name := range peer.tools {
		names = append(names, name)
	}
	slices.Sort(names)
	for _, name := range names {
		spec := peer.tools[name]
		a := nativeMap(spec["annotations"])
		if !src.permits(name) || spec["inputSchema"] == nil || a["destructiveHint"] == true {
			continue
		}
		// A generic command proxy cannot opt itself into the controller.
		schema := nativeMap(spec["inputSchema"])
		if schema["type"] != "object" {
			continue
		}
		props := nativeMap(schema["properties"])
		blocked := false
		for k := range props {
			switch strings.ToLower(k) {
			case "command", "script", "sql", "shell", "tool", "executable", "code":
				blocked = true
			}
		}
		if blocked {
			continue
		}
		effect := nativeMap(spec["_meta"])["argus/action"]
		if a["readOnlyHint"] == true {
			reads = append(reads, name)
			if effect == "review.reply.read" {
				back = name
			}
		} else if effect == "review.reply.create" && a["idempotentHint"] == true {
			reply = name
		}
	}
	slices.Sort(reads)
	if back == "" {
		reply = ""
	}
	return digest(encode([]any{src.Source, src.config, peer.tools})), reads, reply, back
}

func (s *Service) PreviewBotWork(b ProjectBot, c WorkConfig) (WorkScope, error) {
	var w WorkScope
	if !slices.Contains([]int{5, 15, 30, 60}, c.Minutes) || !validBranch(c.Branch) || strings.TrimSpace(c.Instruction) == "" || len(c.Instruction) > 12000 || !slices.Contains([]string{"read", "verify", "mr"}, c.Level) {
		return w, stale
	}
	s.mu.Lock()
	p, e := s.botProject(b.ProjectID)
	s.mu.Unlock()
	if e != nil {
		return w, e
	}
	list, e := s.BotToolCatalog(p.ID, b.hostID(), b.Program, "")
	if e != nil || !slices.ContainsFunc(list, func(t BotToolService) bool { return t.Server == c.Server && t.Source == c.Source }) {
		return w, toolChanged
	}
	src, ok := sourcesForBot(b)[c.Server]
	if !ok || src.Source != c.Source {
		return w, toolChanged
	}
	ctx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
	defer cancel()
	peer, e := connectBotSource(ctx, src)
	if e != nil {
		return w, errors.New("无法读取 MCP 工具清单，请在工具与技能中检查连接")
	}
	defer peer.close()
	w.Catalog, w.Readers, w.Reply, w.Readback = catalogIdentity(src, peer)
	if len(w.Readers) == 0 {
		return w, errors.New("没有可隔离的只读查询工具，请检查 MCP 的 readOnlyHint 声明")
	}
	w.WorkConfig = c
	w.Account = src.Scope + " · " + src.Source[:8]
	w.Repository = digest(encode([]string{p.ID, p.key, p.Directory}))
	w.Agent, w.Model = b.hostID(), b.HostModel
	if err := s.resolveBinding(&b); err != nil {
		return w, err
	}
	w.Worker, w.Program = b.defaultExecutor()
	w.Concurrency = b.Limit
	if w.Concurrency == 0 {
		w.Concurrency = 3
	}
	w.Routing = b.routing(w.Worker, w.Program)
	pref, err := s.Preferences()
	if err != nil {
		return w, err
	}
	w.Routing.inherit(pref)
	w.WorkerModels = w.Routing.Models
	if w.Routing.Fixed != "" {
		w.WorkerModels = []string{w.Routing.Fixed}
	}
	if c.Level != "read" {
		head, he := gitAt(p.Directory, "rev-parse", "--verify", "refs/heads/"+c.Branch)
		if he != nil || !objectID.MatchString(head) {
			return WorkScope{}, errors.New("请先检出本地基线分支")
		}
		if ch := channelFor(w.Worker).bot; !ch.worker || !ch.changes && !ch.contractChanges {
			return WorkScope{}, errors.New("该通道仅支持分析，请在高级选项中选择仅分析")
		}
		if c.Level == "mr" {
			w.Origin, w.Remote = remoteInfo(p.Directory)
			if w.Origin == "" {
				return WorkScope{}, errors.New("请先配置 origin 或选择仅本地修复")
			}
		}
	}
	w.Recipient = workRecipient(b)
	w.Key = digest(encode([]any{w, b.Worker, b.Host.Prompt}))
	return w, nil
}

func workRecipient(b ProjectBot) string {
	if len(b.WorkerPools) == 0 {
		b.WorkerPools = nil
	}
	parts := []any{b.Program, b.hostID(), b.HostModel, b.Binding, b.WorkerPools}
	if policyDigest(b.Execution) != policyDigest(ExecutionPolicy{}) {
		parts = append(parts, policyDigest(b.Execution))
	}
	return digest(encode(parts))
}

func workView(db dbReader, bot string) (WorkView, error) {
	var v WorkView
	var data string
	err := db.QueryRow("SELECT revision,topic,state,due,lease<>'',data FROM bot_policies WHERE bot=?", bot).Scan(&v.Revision, &v.Topic, &v.State, &v.Due, &v.Checking, &data)
	if err != nil {
		return v, err
	}
	err = json.Unmarshal([]byte(data), &v.Scope)
	return v, err
}

func (s *Service) BotWork(bot string) (WorkView, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if _, e := s.bot(bot); e != nil {
		return WorkView{}, e
	}
	v, err := workView(s.db, bot)
	if err == sql.ErrNoRows {
		return WorkView{State: "manual"}, nil
	}
	if err != nil {
		return v, err
	}
	rows, err := s.db.Query("SELECT started,finished,state,detail FROM bot_checks WHERE bot=? ORDER BY started DESC LIMIT 30", bot)
	if err != nil {
		return v, err
	}
	defer rows.Close()
	for rows.Next() {
		var l WorkLog
		if err = rows.Scan(&l.Started, &l.Finished, &l.State, &l.Detail); err != nil {
			return v, err
		}
		v.History = append(v.History, l)
	}
	return v, rows.Err()
}

type WorkRequest struct {
	Bot      ProjectBot
	Config   WorkConfig
	Key      string
	Revision int
}

func (s *Service) CreateWorkingBot(req WorkRequest) (ProjectBot, error) {
	if req.Bot.Revision != 0 || req.Revision != 0 {
		return ProjectBot{}, stale
	}
	w, e := s.PreviewBotWork(req.Bot, req.Config)
	if e != nil {
		return ProjectBot{}, e
	}
	if w.Key != req.Key {
		return ProjectBot{}, toolChanged
	}
	// User turns can use the same read-only tools, never the reply action.
	req.Bot.Tools = nil
	for _, name := range w.Readers {
		req.Bot.Tools = append(req.Bot.Tools, BotTool{w.Server, name, w.Source})
	}
	return s.saveBot(req.Bot, &w)
}

func storeWork(tx *sql.Tx, id, topic string, revision int, w WorkScope) error {
	raw := string(encode(w))
	if _, e := tx.Exec("INSERT INTO bot_scopes VALUES(?,?,?)", id, revision, raw); e != nil {
		return e
	}
	r, e := tx.Exec(`INSERT INTO bot_policies(bot,revision,topic,state,due,data) VALUES(?,?,?,'active',?,?)
 ON CONFLICT(bot) DO UPDATE SET revision=excluded.revision,state='active',due=excluded.due,data=excluded.data
 WHERE revision=excluded.revision-1 AND lease=''`, id, revision, topic, time.Now().UnixMilli(), raw)
	if e != nil {
		return e
	}
	if n, _ := r.RowsAffected(); n != 1 {
		return stale
	}
	return nil
}

func (s *Service) UpdateBotWork(req WorkRequest) error {
	s.mu.Lock()
	b, e := s.bot(req.Bot.ID)
	s.mu.Unlock()
	if e != nil || b.Revision != req.Bot.Revision {
		return stale
	}
	w, e := s.PreviewBotWork(b, req.Config)
	if e != nil {
		return e
	}
	if req.Key != w.Key {
		return toolChanged
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	now, e := s.bot(b.ID)
	if e != nil || now.Revision != b.Revision {
		return stale
	}
	v, e := workView(s.db, b.ID)
	if e != nil || v.Revision != req.Revision || v.Checking {
		return stale
	}
	tx, e := s.db.Begin()
	if e != nil {
		return e
	}
	defer tx.Rollback()
	if e = storeWork(tx, b.ID, v.Topic, v.Revision+1, w); e != nil {
		return e
	}
	if v.Scope.Server != w.Server || v.Scope.Source != w.Source || v.State == "revoked" {
		return toolChanged
	}
	// Rebind outstanding claims only while their original, narrower mandates
	// are still covered. A new instruction never grants an old task more rights.
	old := v.Scope
	if _, e = tx.Exec(`UPDATE bot_ownership SET scope=? WHERE bot=? AND scope=? AND ? AND ? AND ? AND ?
 AND batch IN (SELECT id FROM bot_batches WHERE json_extract(data,'$.Mode')='read' OR
 (json_extract(data,'$.Mode')='verify' AND ?) OR (json_extract(data,'$.Mode')='mr' AND ?))`, w.Key, b.ID, old.Key, old.Branch == w.Branch, old.Repository == w.Repository, old.Recipient == w.Recipient, old.Catalog == w.Catalog, w.Level != "read", w.Level == "mr" && old.Origin == w.Origin); e != nil {
		return e
	}
	return tx.Commit()
}

func (s *Service) ControlBotWork(bot string, revision int, action string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	v, e := workView(s.db, bot)
	if e != nil || v.Revision != revision || v.State == "revoked" || v.State == "review" && action != "revoke" {
		return stale
	}
	switch action {
	case "pause":
		v.State = "paused"
	case "resume", "check":
		if action == "check" && (v.State != "active" || v.Checking) {
			return stale
		}
		v.State = "active"
		v.Due = time.Now().UnixMilli()
	case "revoke":
		v.State = "revoked"
	default:
		return stale
	}
	_, e = s.db.Exec("UPDATE bot_policies SET state=?,due=?,revision=revision+1 WHERE bot=? AND revision=?", v.State, v.Due, bot, revision)
	return e
}

func (s *Service) BotWorkBranches(id string) ([]string, error) {
	s.mu.Lock()
	p, e := s.botProject(id)
	s.mu.Unlock()
	if e != nil {
		return nil, e
	}
	raw, e := gitAt(p.Directory, "for-each-ref", "--format=%(refname:short)", "refs/heads")
	if e != nil {
		return nil, e
	}
	var list []string
	for _, v := range strings.Split(raw, "\n") {
		if validBranch(v) {
			list = append(list, v)
		}
	}
	return list, nil
}
