package live

import (
	"database/sql"
	"encoding/json"
	"slices"
	"strings"
)

const observationSchema = `
CREATE TABLE bot_subscriptions(id TEXT PRIMARY KEY, bot TEXT NOT NULL,instance TEXT NOT NULL,revision INTEGER NOT NULL,watermark INTEGER NOT NULL,active INTEGER NOT NULL,data TEXT NOT NULL);
CREATE INDEX by_source ON bot_subscriptions(instance,active);
CREATE TABLE bot_candidates(receipt TEXT PRIMARY KEY REFERENCES bot_incoming(receipt),state TEXT NOT NULL,chosen TEXT NOT NULL,reason TEXT NOT NULL,alternatives TEXT NOT NULL);
CREATE TABLE bot_claims(request TEXT PRIMARY KEY,ticket TEXT NOT NULL,receipt TEXT NOT NULL,scope TEXT NOT NULL);
CREATE TABLE bot_actions(id TEXT PRIMARY KEY, ticket TEXT NOT NULL, binding TEXT NOT NULL, receipt TEXT NOT NULL, state TEXT NOT NULL, data TEXT NOT NULL);
`

type BotSubscription struct {
	Goal                                                             string
	Worker, Program, Assignee, RepoKey                               string
	BotRevision                                                      int
	Auto, Scope, Head, Branch, Target                                string
	Budget                                                           int
	Since                                                            int64
	ID, Instance, Bot, Project, Topic, Ticket, Resource, Repo, Actor string
	Revision, Priority, SourceRevision                               int
	Active                                                           bool
}
type Observation struct {
	CanPush                                                           bool
	Effects                                                           []EffectReceipt
	Kind                                                              string
	Receipt, State, Reason, Chosen, Title, Resource, Ticket, Instance string
	Options                                                           []string
}
type BotObservation struct {
	Rules  []BotSubscription
	Recent []Observation
}

func (s *Service) SaveObservation(x BotSubscription) (BotSubscription, error) {
	x.Program, x.RepoKey = "", ""
	if x.Auto == "new" && x.Active && x.Worker == "codex" {
		if s.catalog != nil {
			for _, i := range s.catalog.Preferred(func(id string) bool { return id == "codex" }) {
				if i.Usable() {
					x.Program = i.Path
					break
				}
			}
		}
	} else if x.Auto == "new" && x.Active {
		installs, err := s.workerPrograms(func(id string) bool { return id == x.Worker })
		if err != nil {
			return x, err
		}
		for _, a := range installs {
			if a.Agent == x.Worker {
				x.Program = a.Path
				break
			}
		}
		if x.Program == "" {
			return x, stale
		}
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken || len(encode(x)) > 4096 || x.Priority < 0 || x.Priority > 100 {
		return x, stale
	}
	b, err := s.bot(x.Bot)
	if err != nil || b.ProjectID != x.Project {
		return x, stale
	}
	if x.Auto == "new" && x.Active {
		if x.Worker == "codex" && b.hostID() == "codex" {
			x.Program = b.Program
		}
		if b.Revision != x.BotRevision {
			return x, stale
		}
		p, err := s.botProject(b.ProjectID)
		if err != nil {
			return x, err
		}
		x.RepoKey = digest(encode([]string{p.ID, p.key, p.Directory}))
	}
	v, e := loadEventSource(s.db, x.Instance)
	if x.Active && (e != nil || !v.Enabled || v.Revision != x.SourceRevision) {
		return x, stale
	}
	if x.Ticket != "" {
		owner, _, err := readTicketTask(s.db, x.Ticket)
		if err != nil || owner.BotID != x.Bot || owner.ProjectID != x.Project || strings.TrimSpace(x.Resource) == "" {
			return x, stale
		}
		x.Topic = owner.ConversationID
		if x.Topic == "" {
			if err = s.db.QueryRow("SELECT conversation FROM bot_links WHERE batch=?", owner.ID).Scan(&x.Topic); err != nil {
				return x, err
			}
		}
	}
	var topic string
	if x.Active && s.db.QueryRow("SELECT id FROM bot_conversations WHERE id=? AND bot=? AND removed=0", x.Topic, x.Bot).Scan(&topic) != nil {
		return x, stale
	}
	key := digest(encode([]string{x.Instance, x.Bot, x.Ticket, x.Resource, x.Repo, x.Actor}))
	if x.ID != "" && x.ID != key {
		return x, stale
	}
	x.ID = key
	x.Revision++
	tx, e := s.db.Begin()
	if e != nil {
		return x, e
	}
	defer tx.Rollback()
	if e = configureAuto(tx, &x, v); e != nil {
		return x, e
	}
	r, e := tx.Exec(`INSERT INTO bot_subscriptions VALUES(?,?,?,?,(SELECT coalesce(max(seq),0) FROM bot_incoming),?,?)
 ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,watermark=excluded.watermark,active=excluded.active,data=excluded.data WHERE bot_subscriptions.revision=excluded.revision-1`, x.ID, x.Bot, x.Instance, x.Revision, x.Active, string(encode(x)))
	if e != nil {
		return x, e
	}
	if n, _ := r.RowsAffected(); n != 1 {
		return x, stale
	}
	if e = tx.Commit(); e != nil {
		return x, e
	}
	return x, nil
}

func chooseSubscription(rules []BotSubscription) (string, string) {
	if len(rules) == 0 {
		return "", "ignored"
	}
	// Verified existing bindings always precede new intake, independent of priority.
	slices.SortStableFunc(rules, func(a, b BotSubscription) int {
		if (a.Ticket == "") != (b.Ticket == "") {
			if a.Ticket != "" {
				return -1
			}
			return 1
		}
		return b.Priority - a.Priority
	})
	first := rules[0]
	for _, r := range rules[1:] {
		if first.Ticket != "" {
			if r.Ticket != "" && first.Ticket != r.Ticket {
				return "", "conflict"
			}
		} else if first.Priority == r.Priority && first.Bot != r.Bot {
			return "", "conflict"
		}
	}
	if first.Ticket != "" {
		return first.ID, "linked"
	}
	return first.ID, "candidate"
}

func routeObserved(tx *sql.Tx, v EventSource, receipt string, e sourceEvent) error {
	if e.Parent != "" {
		var n int
		if err := tx.QueryRow("SELECT count(*) FROM bot_effects a JOIN bot_incoming i ON a.receipt=i.receipt WHERE i.instance=? AND i.account=? AND (a.id=? OR json_extract(a.data,'$.Proof')=?) AND json_extract(a.data,'$.Resource')=?", v.Instance, v.Account, e.Parent, e.Parent, e.Resource).Scan(&n); err != nil {
			return err
		}
		if n > 0 {
			_, err := tx.Exec("UPDATE bot_routes SET state='echo',reason='写入回声' WHERE receipt=?", receipt)
			return err
		}
	}
	rows, err := tx.Query(`SELECT s.data FROM bot_subscriptions s JOIN bot_incoming i ON i.instance=s.instance
 JOIN project_bots b ON s.bot=b.id JOIN bot_conversations c ON c.id=json_extract(s.data,'$.Topic') AND c.bot=b.id
 WHERE i.receipt=? AND i.seq>s.watermark AND s.active=1 AND c.removed=0 AND coalesce(json_extract(b.data,'$.Removed'),0)=0 ORDER BY s.id`, receipt)
	if err != nil {
		return err
	}
	var eligible []BotSubscription
	for rows.Next() {
		var x BotSubscription
		var raw []byte
		if rows.Scan(&raw) != nil || json.Unmarshal(raw, &x) != nil {
			rows.Close()
			return stale
		}
		if x.Auto == "new" && x.Assignee != e.Assignee || x.SourceRevision != v.Revision || x.Actor != "" && x.Actor != e.Actor || x.Repo != "" && x.Repo != e.Repo || x.Resource != "" && x.Resource != e.Resource {
			continue
		}
		eligible = append(eligible, x)
	}
	if err = rows.Err(); err != nil {
		return err
	}
	rows.Close()
	if len(eligible) > 0 {
		linked, err := linkPriorRequest(tx, v, e, receipt, eligible)
		if err != nil || linked {
			return err
		}
	}
	reasons := map[string]string{}
	var matches []BotSubscription
	for _, x := range eligible {
		if x.Ticket != "" && (e.Type == "review" || e.Type == "mr" || e.Type == "check") {
			b, t, err := readTicketTask(tx, x.Ticket)
			if err != nil || b.BotID != x.Bot {
				continue
			}
			r := reviewObservation(v, t, e, x.Repo, b.Target, x.Resource)
			reasons[x.ID] = r.Reason
			if r.State == "unknown" || r.State == "history" {
				continue
			}
		}
		matches = append(matches, x)
	}
	chosen, state := chooseSubscription(matches)
	why := map[string]string{"ignored": "缺少可信绑定或当前提交证据", "candidate": "拟接手 · 仅观察", "linked": "原任务补充材料", "conflict": "多个任务或 Bot 同时匹配，需核对归属"}[state]
	if reasons[chosen] != "" {
		why = reasons[chosen]
	}
	var options []string
	for _, x := range matches {
		if x.ID != chosen {
			continue
		}
		switch x.Auto {
		case "":
			if x.Goal != "" {
				why, err = observeGoal(tx, x, v, e, receipt, why)
			}
		case "follow":
			why, err = queueCorrection(tx, x, v, e, receipt)
		case "new":
			why, err = acceptAssignment(tx, x, v, e, receipt)
		}
		if err != nil {
			return err
		}
	}
	for _, x := range eligible {
		reason := why
		if x.ID != chosen && state != "conflict" {
			reason = "仅保留来源 · 未获优先归属"
			if reasons[x.ID] != "" {
				reason = reasons[x.ID]
			}
		}
		if _, err = tx.Exec("INSERT OR IGNORE INTO bot_routes VALUES(?,?,?,?,?)", receipt, x.ID, "observed", x.Ticket, reason); err != nil {
			return err
		}
	}
	for _, x := range matches {
		options = append(options, x.ID)
	}
	if state == "candidate" {
		var n int
		if err = tx.QueryRow("SELECT count(*) FROM bot_claims WHERE receipt=?", receipt).Scan(&n); err != nil {
			return err
		}
		if n > 0 {
			state = "claimed"
		}
	}
	if len(eligible) > 0 {
		if _, err = tx.Exec("INSERT OR IGNORE INTO bot_candidates VALUES(?,?,?,?,?)", receipt, state, chosen, why, string(encode(options))); err != nil {
			return err
		}
	}
	_, err = tx.Exec("UPDATE bot_routes SET state='observed' WHERE receipt=? AND binding='observe'", receipt)
	return err
}

func (s *Service) BotObservations(bot string) (BotObservation, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var view BotObservation
	if s.closed || s.broken {
		return view, unavailable
	}
	if _, err := s.bot(bot); err != nil {
		return view, err
	}
	rows, err := s.db.Query("SELECT data FROM bot_subscriptions WHERE bot=? ORDER BY rowid DESC", bot)
	if err != nil {
		return view, err
	}
	for rows.Next() {
		var x BotSubscription
		var raw []byte
		if rows.Scan(&raw) != nil || json.Unmarshal(raw, &x) != nil {
			rows.Close()
			return view, stale
		}
		view.Rules = append(view.Rules, x)
	}
	rows.Close()
	rows, err = s.db.Query(`SELECT i.receipt,i.instance,c.state,c.chosen,coalesce((SELECT CASE a.state WHEN 'verified' THEN '复验通过 · 等待单独授权交付' WHEN 'review' THEN '需人工核对 · 未自动重发' WHEN 'sent' THEN '原任务复验中' END FROM bot_actions a WHERE a.receipt=r.receipt AND a.binding=r.binding LIMIT 1),r.reason),r.ticket,i.data,c.alternatives,
 EXISTS(SELECT 1 FROM bot_actions a WHERE a.receipt=r.receipt AND a.binding=r.binding AND a.state='verified')
 FROM bot_candidates c JOIN bot_incoming i ON i.receipt=c.receipt JOIN bot_routes r ON r.receipt=i.receipt JOIN bot_subscriptions x ON x.id=r.binding
 WHERE x.bot=? ORDER BY i.seq DESC,(r.binding=c.chosen) DESC LIMIT 100`, bot)
	if err != nil {
		return view, err
	}
	defer rows.Close()
	seen := map[string]bool{}
	for rows.Next() {
		var x Observation
		var raw, options []byte
		var e sourceEvent
		if rows.Scan(&x.Receipt, &x.Instance, &x.State, &x.Chosen, &x.Reason, &x.Ticket, &raw, &options, &x.CanPush) != nil || json.Unmarshal(raw, &e) != nil || json.Unmarshal(options, &x.Options) != nil {
			return view, unavailable
		}
		if seen[x.Receipt] {
			continue
		}
		seen[x.Receipt] = true
		x.Kind = e.Type
		x.Title = shortToolText(e.Summary, 140)
		x.Resource = e.Resource
		view.Recent = append(view.Recent, x)
	}
	if err = rows.Err(); err != nil {
		return view, err
	}
	rows.Close()
	effects, err := s.db.Query("SELECT e.data FROM bot_effects e JOIN bot_tickets t ON e.ticket=t.id WHERE t.bot=? ORDER BY e.rowid DESC LIMIT 300", bot)
	if err != nil {
		return view, err
	}
	defer effects.Close()
	for effects.Next() {
		var raw []byte
		var effect EffectReceipt
		if effects.Scan(&raw) != nil || json.Unmarshal(raw, &effect) != nil {
			return view, stale
		}
		for j, r := range view.Recent {
			if r.Receipt == effect.Receipt {
				view.Recent[j].Effects = append(r.Effects, effect)
				break
			}
		}
	}
	return view, effects.Err()
}

type ObservationChoice struct{ ID, Name string }
type ObservationConflict struct {
	Receipt, Title, Resource string
	Options                  []ObservationChoice
}

func (s *Service) ObservationConflicts() ([]ObservationConflict, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return nil, unavailable
	}
	rows, err := s.db.Query(`SELECT i.receipt,i.data,x.id,json_extract(b.data,'$.Name'),x.data
 FROM bot_candidates c JOIN bot_incoming i ON c.receipt=i.receipt JOIN json_each(c.alternatives) a JOIN bot_subscriptions x ON x.id=a.value
 JOIN project_bots b ON x.bot=b.id JOIN event_sources v ON v.id=x.instance
 WHERE c.state='conflict' AND x.active=1 AND x.watermark<i.seq AND v.enabled=1 AND v.revision=json_extract(x.data,'$.SourceRevision') AND coalesce(json_extract(b.data,'$.Removed'),0)=0 ORDER BY i.seq DESC,x.id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []ObservationConflict{}
	for rows.Next() {
		var id string
		var raw, rule []byte
		var choice ObservationChoice
		var evt sourceEvent
		var sub BotSubscription
		if rows.Scan(&id, &raw, &choice.ID, &choice.Name, &rule) != nil || json.Unmarshal(raw, &evt) != nil || json.Unmarshal(rule, &sub) != nil {
			return nil, stale
		}
		if sub.Ticket != "" {
			choice.Name += " · " + sub.Ticket[:min(8, len(sub.Ticket))]
		}
		if len(out) == 0 || out[len(out)-1].Receipt != id {
			out = append(out, ObservationConflict{Receipt: id, Title: shortToolText(evt.Summary, 120), Resource: evt.Resource})
		}
		item := &out[len(out)-1]
		item.Options = append(item.Options, choice)
	}
	return out, rows.Err()
}
func (s *Service) ResolveObservation(receipt, choice string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return unavailable
	}
	tx, e := s.db.Begin()
	if e != nil {
		return e
	}
	defer tx.Rollback()
	r, e := tx.Exec(`UPDATE bot_candidates SET chosen=?,state='reviewed',reason='手动确认归属 · 仅观察' WHERE receipt=? AND state='conflict' AND EXISTS(
 SELECT 1 FROM json_each(bot_candidates.alternatives) a JOIN bot_subscriptions x ON x.id=a.value JOIN event_sources v ON v.id=x.instance JOIN bot_incoming i ON i.receipt=bot_candidates.receipt WHERE a.value=? AND x.active=1 AND x.watermark<i.seq AND v.enabled=1 AND v.revision=json_extract(x.data,'$.SourceRevision'))`, choice, receipt, choice)
	if e != nil {
		return e
	}
	if n, _ := r.RowsAffected(); n != 1 {
		return stale
	}
	if _, e = tx.Exec("UPDATE bot_routes SET reason=CASE WHEN binding=? THEN '已确认归属 · 仅观察' ELSE '已交由其他订阅观察' END WHERE receipt=?", choice, receipt); e != nil {
		return e
	}
	return tx.Commit()
}
