package live

import (
	"database/sql"
	"encoding/json"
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
	Revision                int
	Batches                 []string
	Messages                []BotMessage
}

func (s *Service) OpenBotConversation(bot string) (Conversation, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return Conversation{}, unavailable
	}
	if _, e := s.bot(bot); e != nil {
		return Conversation{}, e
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
	result, e := s.db.Exec("UPDATE bot_conversations SET draft=?,revision=revision+1 WHERE id=? AND bot=? AND revision=?", text, id, bot, revision)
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
	rows, e := s.db.Query("SELECT id,bot,title,draft,revision FROM bot_conversations WHERE bot=? ORDER BY rowid DESC", bot)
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
	links, e := s.db.Query("SELECT conversation,batch FROM bot_links l JOIN bot_conversations c ON l.conversation=c.id WHERE c.bot=? ORDER BY l.rowid", bot)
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
	messages, e := s.db.Query("SELECT m.conversation,m.id,kind,body,ref,stamp,COALESCE(w.summary,''),COALESCE(w.state,'') FROM bot_messages m JOIN bot_conversations c ON m.conversation=c.id LEFT JOIN bot_wakes w ON w.id=m.id WHERE c.bot=? ORDER BY m.seq", bot)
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
		if findings != "" {
			var report citedReport
			if strings.HasPrefix(findings, "[") { // BV5-15 retained cited findings only.
				_ = json.Unmarshal([]byte(findings), &m.Findings)
			} else if json.Unmarshal([]byte(findings), &report) == nil {
				m.Sources, m.Findings = report.Sources, report.Findings
			}
		}
		c.Messages = append(c.Messages, m)
	}
	// Planner sessions are private. Expose only the current visible answer,
	// with the same key as the single committed journal entry.
	for j := len(s.order) - 1; j >= 0; j-- {
		a := s.sessions[s.order[j]]
		if a == nil || a.coordinator != nil && a.coordinator.report != nil || !a.Planner || a.Discussion == "" || a.ExecutionID == "" {
			continue
		}
		if i, ok := index[a.Discussion]; ok {
			c := &out[i]
			c.Messages = append(c.Messages, BotMessage{ID: a.ID, Kind: "stream", Body: a.plannerText()})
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
	r, e := tx.Exec("INSERT INTO bot_links SELECT ?,id FROM bot_conversations WHERE id=? AND bot=?", b.ID, b.ConversationID, b.BotID)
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
