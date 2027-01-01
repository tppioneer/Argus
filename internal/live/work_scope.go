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
	WorkConfig
	Key, Account, Catalog, Repository, Remote, Origin, Agent, Model, Worker, Program string
	Readers                                                                          []string
	Reply, Readback                                                                  string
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
	for name, spec := range peer.tools {
		a := nativeMap(spec["annotations"])
		if spec["inputSchema"] == nil || a["destructiveHint"] == true {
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
	w.Worker, w.Program = b.hostID(), b.Program
	if c.Level != "read" {
		head, he := gitAt(p.Directory, "rev-parse", "--verify", "refs/heads/"+c.Branch)
		if he != nil || !objectID.MatchString(head) {
			return WorkScope{}, errors.New("请先检出本地基线分支")
		}
		if !channelFor(w.Worker).bot.worker {
			return WorkScope{}, errors.New("当前 Agent 不支持隔离执行")
		}
		if c.Level == "mr" {
			w.Origin, w.Remote = remoteInfo(p.Directory)
			if w.Origin == "" {
				return WorkScope{}, errors.New("请先配置 origin 或选择仅本地修复")
			}
		}
	}
	w.Key = digest(encode([]any{w, b.WorkerPools, b.Worker, b.Limit, b.Host.Prompt}))
	return w, nil
}

func workView(db dbReader, bot string) (WorkView, error) {
	var v WorkView
	var data string
	err := db.QueryRow("SELECT revision,topic,state,due,lease<>'',data FROM bot_policies WHERE bot=?", bot).Scan(&v.Revision, &v.Topic, &v.State, &v.Due, &v.Checking, &data)
	if err != nil {
		return v, err
	}
	return v, json.Unmarshal([]byte(data), &v.Scope)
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
