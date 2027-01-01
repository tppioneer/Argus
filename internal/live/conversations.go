package live

import (
	"database/sql"
	"encoding/json"
	"errors"
	"strings"
)

// A thread is a durable view over batches, never a second owner of their tasks.
const conversationSchema = `
CREATE TABLE bot_conversations(id TEXT PRIMARY KEY,bot TEXT NOT NULL REFERENCES project_bots(id),title TEXT NOT NULL,draft TEXT NOT NULL DEFAULT '', revision INTEGER NOT NULL DEFAULT 1);
CREATE INDEX bot_history ON bot_conversations(bot);
CREATE TABLE bot_links(batch TEXT PRIMARY KEY REFERENCES bot_batches(id),conversation TEXT NOT NULL REFERENCES bot_conversations(id));
CREATE TABLE bot_messages(seq INTEGER PRIMARY KEY,id TEXT UNIQUE NOT NULL,conversation TEXT NOT NULL REFERENCES bot_conversations(id),kind TEXT NOT NULL,body TEXT NOT NULL,ref TEXT NOT NULL DEFAULT '',stamp INTEGER NOT NULL DEFAULT(unixepoch()));
CREATE INDEX bot_stream ON bot_messages(conversation,seq);
INSERT INTO bot_conversations(id,bot,title) SELECT 'legacy-'||id,bot,COALESCE(substr(json_extract(data,'$.Sources[0]'),1,32),'历史批次') FROM bot_batches ORDER BY rowid;
INSERT INTO bot_links SELECT id,'legacy-'||id FROM bot_batches;
`

type BotMessage struct {
	Sources             []Evidence `json:",omitempty"`
	Findings            []Finding  `json:",omitempty"`
	ReportState         string     `json:",omitempty"`
	ID, Kind, Body, Ref string
	Stamp               int64
}
type Conversation struct {
	ID, BotID, Title, Draft string
	Turn                    string `json:",omitempty"`
	Revision                int
	Batches                 []string
	Messages                []BotMessage
}

// Reuse the empty draft across navigation and restart.
func (s *Service) InitialBotConversation(bot string) (Conversation, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var existing bool
	if s.closed || s.broken {
		return Conversation{}, unavailable
	}
	if e := s.db.QueryRow("SELECT EXISTS(SELECT 1 FROM bot_conversations WHERE bot=? AND removed=0)", bot).Scan(&existing); e != nil || existing {
		return Conversation{}, e
	}
	return s.openTopic(bot)
}
func (s *Service) OpenBotConversation(bot string) (Conversation, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.openTopic(bot)
}
func (s *Service) openTopic(bot string) (Conversation, error) {
	if s.closed || s.broken {
		return Conversation{}, unavailable
	}
	if _, e := s.bot(bot); e != nil {
		return Conversation{}, e
	}
	var empty Conversation
	if s.db.QueryRow("SELECT id,title,revision FROM bot_conversations c WHERE bot=? AND removed=0 AND draft='' AND title='新对话' AND NOT EXISTS(SELECT 1 FROM bot_messages WHERE conversation=c.id) AND NOT EXISTS(SELECT 1 FROM bot_links WHERE conversation=c.id) LIMIT 1", bot).Scan(&empty.ID, &empty.Title, &empty.Revision) == nil {
		empty.BotID = bot
		return empty, nil
	}
	c := Conversation{ID: uid(), BotID: bot, Title: "新对话", Revision: 1}
	_, err := s.db.Exec("INSERT INTO bot_conversations(id,bot,title) VALUES(?,?,?)", c.ID, bot, c.Title)
	return c, err
}

func (s *Service) SaveBotDraft(bot, id, text string, revision int) (int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return 0, unavailable
	}
	if len(text) > 256000 {
		return 0, stale
	}
	result, e := s.db.Exec("UPDATE bot_conversations SET draft=?,revision=revision+1 WHERE removed=0 AND id=? AND bot=? AND revision=?", text, id, bot, revision)
	if e != nil {
		return 0, e
	}
	if n, _ := result.RowsAffected(); n != 1 {
		return 0, stale
	}
	return revision + 1, nil
}

func (s *Service) BotConversations(bot string) ([]Conversation, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return nil, unavailable
	}
	if s.projectedSeq != s.seq || !s.projected {
		if err := s.projectReceipts(); err != nil {
			return nil, err
		}
		s.projectedSeq = s.seq
		s.projected = true
	}
	rows, e := s.db.Query("SELECT id,bot,title,draft,revision FROM bot_conversations WHERE removed=0 AND bot=? ORDER BY rowid DESC", bot)
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	index := map[string]int{}
	out := []Conversation{}
	for rows.Next() {
		var c Conversation
		if e = rows.Scan(&c.ID, &c.BotID, &c.Title, &c.Draft, &c.Revision); e != nil {
			return nil, e
		}
		index[c.ID] = len(out)
		out = append(out, c)
	}
	if e = rows.Err(); e != nil {
		return nil, e
	}
	links, e := s.db.Query("SELECT conversation,batch FROM bot_links l JOIN bot_conversations c ON l.conversation=c.id WHERE c.bot=? AND c.removed=0 ORDER BY l.rowid", bot)
	if e != nil {
		return nil, e
	}
	defer links.Close()
	for links.Next() {
		var id, b string
		if e = links.Scan(&id, &b); e != nil {
			return nil, e
		}
		c := &out[index[id]]
		c.Batches = append(c.Batches, b)
	}
	if e = links.Err(); e != nil {
		return nil, e
	}
	messages, e := s.db.Query("SELECT m.conversation,m.id,kind,body,ref,stamp,COALESCE(w.summary,''),COALESCE(w.state,'') FROM bot_messages m JOIN bot_conversations c ON m.conversation=c.id LEFT JOIN bot_wakes w ON w.id=m.id WHERE c.bot=? AND c.removed=0 ORDER BY m.seq", bot)
	if e != nil {
		return nil, e
	}
	defer messages.Close()
	for messages.Next() {
		var id string
		var m BotMessage
		var findings string
		if e = messages.Scan(&id, &m.ID, &m.Kind, &m.Body, &m.Ref, &m.Stamp, &findings, &m.ReportState); e != nil {
			return nil, e
		}
		c := &out[index[id]]
		m.readFindings(findings)
		c.Messages = append(c.Messages, m)
	}
	// Planner sessions are private. Expose only the current visible answer,
	// with the same key as the single committed journal entry.
	for j := len(s.order) - 1; j >= 0; j-- {
		a := s.sessions[s.order[j]]
		if a == nil || a.coordinator != nil && (a.coordinator.report != nil || a.coordinator.check != nil) || !a.Planner || a.Discussion == "" || a.ExecutionID == "" {
			continue
		}
		if i, ok := index[a.Discussion]; ok {
			c := &out[i]
			if a.coordinator != nil && (a.link != nil || a.checkCancel != nil) {
				c.Turn = a.ExecutionID
			}
			c.Messages = append(c.Messages, BotMessage{ID: a.ID, Kind: "stream", Body: a.discussionText(s.db)})
		}
	}
	return out, messages.Err()
}

func (b *Batch) linkConversation(tx *sql.Tx) error {
	if b.Revision != 1 {
		return nil
	}
	if b.ConversationID == "" {
		b.ConversationID = "legacy-" + b.ID
		if _, e := tx.Exec("INSERT INTO bot_conversations(id,bot,title) VALUES(?,?,?)", b.ConversationID, b.BotID, shortTitle(strings.Join(b.Sources, " "))); e != nil {
			return e
		}
	}
	r, e := tx.Exec("INSERT INTO bot_links SELECT ?,id FROM bot_conversations WHERE removed=0 AND id=? AND bot=?", b.ID, b.ConversationID, b.BotID)
	if e != nil {
		return e
	}
	if n, _ := r.RowsAffected(); n != 1 {
		return stale
	}
	return nil
}
func shortTitle(text string) string {
	v := []rune(strings.TrimSpace(strings.Split(text, "\n")[0]))
	return string(v[:min(32, len(v))])
}
func addMessage(tx *sql.Tx, id, conversation, kind, body, ref string) error {
	_, e := tx.Exec("INSERT INTO bot_messages(id,conversation,kind,body,ref) VALUES(?,?,?,?,?)", id, conversation, kind, body, ref)
	if e != nil {
		return e
	}
	if kind == "user" {
		_, e = tx.Exec("UPDATE bot_conversations SET draft='',title=CASE WHEN title='新对话' THEN ? ELSE title END,revision=revision+1 WHERE id=?", shortTitle(body), conversation)
	}
	return e
}

// Remove the history entry, not the task owner, receipts or session bindings.
func (s *Service) DeleteBotConversation(project, bot, id string, revision, batches int) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return unavailable
	}
	if s.turnTail[id] != nil {
		return errors.New("主控还在处理这段对话，请稍后再试")
	}
	for _, a := range s.sessions {
		if (a.Discussion == id || a.BatchID != "" && a.TaskID != "") && (a.ExecutionID != "" || a.waiting() || len(a.Queue) > 0 || a.shipping()) {
			if a.Discussion == id {
				return errors.New("对话仍在处理")
			}
			var owner string
			if e := s.db.QueryRow("SELECT conversation FROM bot_links WHERE batch=?", a.BatchID).Scan(&owner); e != nil && e != sql.ErrNoRows {
				return e
			}
			if owner == id {
				return errors.New("仍有执行或待处理请求")
			}
		}
	}
	tx, e := s.db.Begin()
	if e != nil {
		return e
	}
	defer tx.Rollback()
	res, e := tx.Exec(`UPDATE bot_conversations SET removed=1,draft='',revision=revision+1
 WHERE id=? AND bot=? AND revision=? AND removed=0
 AND EXISTS(SELECT 1 FROM project_bots WHERE id=? AND project=?)
 AND (SELECT COUNT(*) FROM bot_links WHERE conversation=?)=?
 AND NOT EXISTS(SELECT 1 FROM bot_links l JOIN bot_batches b ON l.batch=b.id
 WHERE l.conversation=? AND COALESCE(json_extract(b.data,'$.State'),'') NOT IN ('done','cancelled'))
 AND NOT EXISTS(SELECT 1 FROM bot_tickets WHERE topic=bot_conversations.id AND `+openFollowSQL+`)
 AND NOT EXISTS(SELECT 1 FROM bot_wakes WHERE conversation=? AND state IN ('pending','ready','started'))`, id, bot, revision, bot, project, id, batches, id, id)
	if e != nil {
		return e
	}
	if n, _ := res.RowsAffected(); n != 1 {
		return errors.New("对话已变化，或仍有任务、决定或汇总未结束，请稍后重试")
	}
	var next string
	e = tx.QueryRow("SELECT id FROM bot_conversations WHERE bot=? AND removed=0 ORDER BY rowid DESC LIMIT 1", bot).Scan(&next)
	if e == sql.ErrNoRows {
		next = uid()
		_, e = tx.Exec("INSERT INTO bot_conversations(id,bot,title) VALUES(?,?,'新对话')", next, bot)
	}
	if e != nil {
		return e
	}
	if _, e = tx.Exec("UPDATE bot_policies SET topic=? WHERE bot=? AND topic=?", next, bot, id); e != nil {
		return e
	}
	return tx.Commit()
}

func (m *BotMessage) readFindings(findings string) {
	if findings == "" {
		return
	}
	var report citedReport
	if strings.HasPrefix(findings, "[") { // BV5-15 retained cited findings only.
		_ = json.Unmarshal([]byte(findings), &m.Findings)
	} else if json.Unmarshal([]byte(findings), &report) == nil {
		m.Sources, m.Findings = report.Sources, report.Findings
	}
}

// StopBotTurn is intentionally narrower than the session stop command. A
// background check, summary, or delegated task never receives the signal.
func (s *Service) StopBotTurn(bot, topic, run, execution string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	a := s.sessions[run]
	if s.closed || s.broken || a == nil || !a.Planner || a.Discussion != topic || a.ExecutionID != execution || execution == "" {
		return stale
	}
	m := a.coordinator
	if m == nil || m.bot != bot || m.check != nil || m.report != nil {
		return stale
	}
	m.ready.Store(false)
	if a.link != nil {
		a.link.cancel()
		return nil
	}
	if a.checkCancel != nil {
		a.checkCancel()
		return nil
	}
	return stale
}
