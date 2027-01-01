package live

import "database/sql"

// One owner per dispatched worker. Session JSON remains the source of truth for
// reopening a thread, the index is updated in the same transaction.
const botGroupingSchema = `
CREATE TABLE bot_native_containers(bot TEXT NOT NULL,agent TEXT NOT NULL,scope TEXT NOT NULL,kind TEXT NOT NULL,native_id TEXT NOT NULL,name TEXT NOT NULL,PRIMARY KEY(bot,agent,scope));
CREATE TABLE bot_native_members(session TEXT PRIMARY KEY REFERENCES live_sessions(id) ON DELETE CASCADE,bot TEXT NOT NULL,task TEXT NOT NULL,agent TEXT NOT NULL,scope TEXT NOT NULL,thread TEXT NOT NULL,container TEXT NOT NULL,state TEXT NOT NULL);
CREATE INDEX bot_members_by_owner ON bot_native_members(bot,agent,scope);
UPDATE live_sessions AS s SET data=json_set(s.data,'$.BotOwner',b.bot,'$.GroupState','local')
FROM bot_batches AS b WHERE b.id=json_extract(s.data,'$.BatchID') AND b.bot<>'' AND json_extract(s.data,'$.TaskID')<>'' AND NOT coalesce(json_extract(s.data,'$.Planner'),0) AND NOT coalesce(json_extract(s.data,'$.Imported'),0);
INSERT INTO bot_native_members SELECT id,json_extract(data,'$.BotOwner'),json_extract(data,'$.TaskID'),coalesce(json_extract(data,'$.Installation.Agent'),''),'',coalesce(json_extract(data,'$.Thread'),''),'','local' FROM live_sessions WHERE json_extract(data,'$.BotOwner')<>'';
`

func (s *Service) bindBotGroup(a *session, b *Batch) {
	if b.BotID == "" || a.TaskID == "" || a.Planner || a.Imported {
		return
	}
	a.BotOwner = b.BotID
	a.GroupState = "local"
	if bot, err := s.bot(b.BotID); err == nil {
		a.GroupEnabled = bot.NativeGroup
	}
}

func (a *session) persistGroup(tx *sql.Tx) error {
	if a.BotOwner == "" {
		return nil
	}
	_, err := tx.Exec(`INSERT INTO bot_native_members VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(session) DO UPDATE SET scope=excluded.scope,thread=excluded.thread,container=excluded.container,state=excluded.state WHERE scope<>excluded.scope OR thread<>excluded.thread OR container<>excluded.container OR state<>excluded.state`, a.ID, a.BotOwner, a.TaskID, a.Installation.Agent, a.GroupScope, a.Thread, a.GroupContainer, a.GroupState)
	return err
}

type botGroup struct{ bot, agent, scope, kind, id, name string }

func (s *Service) findGroup(g *botGroup) error {
	return s.db.QueryRow("SELECT native_id,name FROM bot_native_containers WHERE bot=? AND agent=? AND scope=?", g.bot, g.agent, g.scope).Scan(&g.id, &g.name)
}
func (s *Service) rememberGroup(g botGroup) error {
	if g.id == "" || g.scope == "" {
		return stale
	}
	_, e := s.db.Exec("INSERT INTO bot_native_containers VALUES(?,?,?,?,?,?) ON CONFLICT DO NOTHING", g.bot, g.agent, g.scope, g.kind, g.id, g.name)
	if e != nil {
		return e
	}
	expected := g.id
	if e = s.findGroup(&g); e != nil || g.id != expected {
		return stale
	}
	return nil
}
func (g botGroup) marker() string {
	return digest(encode([]string{"argus-bot", g.bot, g.agent, g.scope}))
}
func (s *Service) setBotGrouping(id string, revision int, enabled bool) (ProjectBot, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return ProjectBot{}, unavailable
	}
	bot, e := s.bot(id)
	if e != nil || bot.Revision != revision {
		return ProjectBot{}, stale
	}
	bot.NativeGroup = enabled
	bot.Revision++
	res, e := s.db.Exec("UPDATE project_bots SET revision=?,data=? WHERE id=? AND revision=?", bot.Revision, string(encode(bot)), id, revision)
	if e != nil {
		return ProjectBot{}, e
	}
	if n, _ := res.RowsAffected(); n != 1 {
		return ProjectBot{}, stale
	}
	_ = s.db.QueryRow("SELECT board FROM bot_boards WHERE bot=?", id).Scan(&bot.BoardID)
	return bot, nil
}

// Use the same product keys as native history. OpenCode run and ACP share
// a store, so a change of transport must not surface a second item.
func (s *Service) groupedThreads() (map[string]bool, error) {
	out := map[string]bool{}
	rows, e := s.db.Query(`SELECT agent,thread FROM bot_native_members WHERE thread<>'' UNION ALL SELECT agent,native_id FROM bot_native_containers WHERE kind='parent' AND native_id<>''`)
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	for rows.Next() {
		var ag, id string
		if e = rows.Scan(&ag, &id); e != nil {
			return nil, e
		}
		out[productID(ag)+"/"+id] = true
	}
	return out, rows.Err()
}
