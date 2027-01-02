package live

import (
	"cmp"
	"database/sql"
	"encoding/json"
	"regexp"
	"slices"
)

// Only ownership and meaningful activity are durable. Membership follows the
// original batch link, never the current tab, project name or latest follow-up.
const botBoardSchema = `
CREATE TABLE bot_boards(bot TEXT PRIMARY KEY REFERENCES project_bots(id),
 board TEXT NOT NULL UNIQUE REFERENCES boards(id) ON DELETE CASCADE);
ALTER TABLE bot_conversations ADD COLUMN active INTEGER NOT NULL DEFAULT 0;
UPDATE bot_conversations SET active=coalesce((SELECT max(stamp)*1000 FROM bot_messages
 WHERE conversation=bot_conversations.id AND kind NOT IN ('activity','query')),0);
CREATE TRIGGER bot_board_message AFTER INSERT ON bot_messages
 WHEN new.kind NOT IN ('activity','query')
 BEGIN UPDATE bot_conversations SET active=max(active,cast(unixepoch('subsec')*1000 AS integer)) WHERE id=new.conversation; END;
CREATE INDEX board_links_by_topic ON bot_links(conversation);
`

func boardDecisionChanged(previous, next Batch) bool {
	pending := func(b Batch) []string {
		var ids []string
		if b.ReadScope != nil {
			ids = append(ids, b.ReadScope.ID)
		}
		for _, t := range b.Tasks {
			if id, _ := b.taskDecision(t); id != "" {
				ids = append(ids, id)
			}
			if t.Rule != nil && t.Rule.State == "pending" {
				ids = append(ids, t.Rule.ID)
			}
		}
		return ids
	}
	return !slices.Equal(pending(previous), pending(next))
}

// Only display an explicit public ticket label, never the source text.
var boardTicket = regexp.MustCompile(`(?i)\bDTS[ #:-]*[0-9]{5,20}\b`)

func taskTicket(a *session) string {
	for _, item := range a.Items {
		if item.Assignment != nil {
			for _, line := range item.Assignment.Originals {
				if ref := boardTicket.FindString(line); ref != "" {
					return ref
				}
			}
			break
		}
	}
	return ""
}

type BoardTopic struct {
	ID, Title                     string
	Activity                      int64
	Done, Total, Running, Waiting int
	Deleted                       bool
}
type BoardWait struct{ Topic, Title, Summary, Key string }
type BotBoardView struct {
	Recent  []BoardTopic
	Current *BoardTopic
	Waiting []BoardWait
	Cards   []BoardCard
}

func ensureBotBoard(tx *sql.Tx, b ProjectBot) (string, error) {
	var id string
	err := tx.QueryRow("SELECT board FROM bot_boards WHERE bot=?", b.ID).Scan(&id)
	if err != sql.ErrNoRows {
		return id, err
	}
	id = uid()
	if _, err = tx.Exec("INSERT INTO boards VALUES(?,?,'auto',1)", id, b.Name); err != nil {
		return "", err
	}
	_, err = tx.Exec("INSERT INTO bot_boards VALUES(?,?)", b.ID, id)
	return id, err
}

// Explicit action only, including after a user deletes a linked board.
func (s *Service) EnsureBotBoard(bot string) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return "", unavailable
	}
	b, e := s.bot(bot)
	if e != nil {
		return "", e
	}
	tx, e := s.db.Begin()
	if e != nil {
		return "", e
	}
	defer tx.Rollback()
	id, e := ensureBotBoard(tx, b)
	if e != nil {
		return "", e
	}
	return id, tx.Commit()
}

func (s *Service) ReadBotBoard(board, topic string) (BotBoardView, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return BotBoardView{}, unavailable
	}
	return s.botBoard(board, topic, true)
}

type topicState struct {
	BoardTopic
	children []*session
}

func (s *Service) botBoard(board, selected string, details bool) (BotBoardView, error) {
	v := BotBoardView{Recent: []BoardTopic{}, Cards: []BoardCard{}, Waiting: []BoardWait{}}
	rows, e := s.db.Query(`SELECT c.id,c.title,c.active,c.removed,coalesce(l.batch,'')
 FROM bot_boards x JOIN bot_conversations c ON c.bot=x.bot
 LEFT JOIN bot_links l ON l.conversation=c.id WHERE x.board=? ORDER BY c.rowid DESC`, board)
	if e != nil {
		return v, e
	}
	defer rows.Close()
	byID, byBatch := map[string]*topicState{}, map[string]*topicState{}
	var ordered []*topicState
	for rows.Next() {
		var t BoardTopic
		var batch string
		if e = rows.Scan(&t.ID, &t.Title, &t.Activity, &t.Deleted, &batch); e != nil {
			return v, e
		}
		if t.Deleted {
			t.Title = "原对话已删除"
		}
		if byID[t.ID] == nil {
			byID[t.ID] = &topicState{BoardTopic: t}
			ordered = append(ordered, byID[t.ID])
		}
		if batch != "" {
			byBatch[batch] = byID[t.ID]
		}
	}
	if e = rows.Err(); e != nil {
		return v, e
	}
	goals, e := s.db.Query("SELECT g.batch,g.task,g.data,COALESCE(json_extract(b.data,'$.Tasks[0].Review.MR'),'') FROM bot_tickets g LEFT JOIN bot_batches b ON b.id=g.batch AND json_extract(b.data,'$.Tasks[0].ID')=g.task WHERE g.bot=(SELECT bot FROM bot_boards WHERE board=?)", board)
	if e != nil {
		return v, e
	}
	published := map[[2]string]bool{}
	tickets := map[[2]string]Ticket{}
	for goals.Next() {
		var b, id string
		var raw []byte
		var info Ticket
		var mr string
		if goals.Scan(&b, &id, &raw, &mr) != nil || json.Unmarshal(raw, &info) != nil {
			goals.Close()
			return v, unavailable
		}
		tickets[[2]string{b, id}] = info
		published[[2]string{b, id}] = mr != ""
	}
	if e = goals.Err(); e != nil {
		return v, e
	}
	goals.Close()
	// A replacement session is a new attempt of the same task, not another card.
	superseded := map[string]bool{}
	waiting := map[string]string{}
	moves, e := s.db.Query(`SELECT json_extract(t.value,'$.SessionID'),json_extract(t.value,'$.Previous'),json_extract(t.value,'$.Handoff.Stage') FROM bot_batches b JOIN json_each(b.data,'$.Tasks') t WHERE b.bot=(SELECT bot FROM bot_boards WHERE board=?) AND json_extract(t.value,'$.Handoff.ID') IS NOT NULL`, board)
	if e != nil {
		return v, e
	}
	defer moves.Close()
	for moves.Next() {
		var id, stage string
		var prev []byte
		if e = moves.Scan(&id, &prev, &stage); e != nil {
			return v, e
		}
		var ids []string
		if len(prev) > 0 {
			if e = json.Unmarshal(prev, &ids); e != nil {
				return v, e
			}
		}
		for _, sid := range ids {
			if sid != id {
				superseded[sid] = true
			}
		}
		if stage == "review" {
			waiting[id] = "待确认移交"
		}
		if (stage == "queued" || stage == "restoring") && id == "" && len(ids) > 0 {
			prior := ids[len(ids)-1]
			delete(superseded, prior)
			waiting[prior] = "等待执行名额"
		}
	}
	if e = moves.Err(); e != nil {
		return v, e
	}
	projectCard := func(a *session, c BoardCard) BoardCard {
		if info, ok := tickets[[2]string{a.BatchID, a.TaskID}]; ok {
			c.Outcome = &info
			if published[[2]string{a.BatchID, a.TaskID}] && a.ExecutionID == "" && a.WorkerReview != nil && a.WorkerReview.Delivery == "checking" {
				c.Phase, c.Summary, c.Group = "已创建 MR", "平台已核实 MR", "done"
				if info.Goal == "merge" && info.State == "completed" {
					c.Phase, c.Summary = "已合并", "平台已确认合入"
				}
				if info.State == "stopped" {
					c.Phase, c.Summary = "已停止", info.Waiting
				}
			}
			if info.State == "open" && info.Waiting != "" && c.Group == "done" {
				c.Group = "wait"
				c.Summary = info.Waiting
			}
		}
		if msg := waiting[a.ID]; msg != "" {
			c.Group = "wait"
			c.Summary = msg
		}
		return c
	}
	projects := map[string]string{}
	for _, p := range s.projects {
		if !p.Hidden {
			projects[p.ID] = p.Name
		}
	}
	seen := map[string]bool{}
	for _, sid := range s.order {
		a := s.sessions[sid]
		if a == nil || a.Planner || a.TaskID == "" || a.Archived || a.Removed || a.Detached || a.SourceArchived || projects[a.ProjectID] == "" || seen[sid] || superseded[sid] {
			continue
		}
		t := byBatch[a.BatchID]
		if t == nil {
			continue
		}
		seen[sid] = true
		t.children = append(t.children, a)
		c := projectCard(a, a.boardCard(boardKey(a), a.ProjectID, projects[a.ProjectID], 0, false))
		t.Total++
		t.Activity = max(t.Activity, c.Since, c.Observed)
		switch c.Group {
		case "done":
			t.Done++
		case "run":
			t.Running++
		case "wait":
			t.Waiting++
		}
	}
	slices.SortStableFunc(ordered, func(a, b *topicState) int { return cmp.Compare(b.Activity, a.Activity) })
	var current *topicState
	for _, t := range ordered {
		if t.Deleted && t.Total == 0 {
			continue
		}
		if len(v.Recent) < 5 {
			v.Recent = append(v.Recent, t.BoardTopic)
		}
		if current == nil || t.ID == selected {
			current = t
		}
	}
	if !details || current == nil {
		return v, nil
	}
	v.Current = &current.BoardTopic
	for _, t := range ordered {
		if t != current && t.Waiting == 0 {
			continue
		}
		for _, a := range t.children {
			c := projectCard(a, a.boardCard(boardKey(a), a.ProjectID, projects[a.ProjectID], 0, true))
			if t == current {
				c.Ticket = taskTicket(a)
				v.Cards = append(v.Cards, c)
			} else if c.Group == "wait" {
				v.Waiting = append(v.Waiting, BoardWait{t.ID, t.Title, c.Summary, c.Key})
			}
		}
	}
	return v, nil
}

// Detach before retiring the bot, preserving the actual sessions as ordinary members.
func (s *Service) detachBotBoard(tx *sql.Tx, id string) error {
	var board string
	e := tx.QueryRow("SELECT board FROM bot_boards WHERE bot=?", id).Scan(&board)
	if e == sql.ErrNoRows {
		return nil
	}
	if e != nil {
		return e
	}
	_, e = tx.Exec(`INSERT INTO board_members SELECT ?, 's/'||s.id, s.rowid FROM live_sessions s
 JOIN bot_batches b ON b.id=json_extract(s.data,'$.BatchID') AND b.bot=?
 WHERE coalesce(json_extract(s.data,'$.TaskID'),'')!='' AND coalesce(json_extract(s.data,'$.Planner'),0)=0
 AND coalesce(json_extract(s.data,'$.Archived'),0)=0 AND coalesce(json_extract(s.data,'$.Removed'),0)=0`, board, id)
	if e != nil {
		return e
	}
	if _, e = tx.Exec("DELETE FROM bot_boards WHERE bot=?", id); e != nil {
		return e
	}
	_, e = tx.Exec("UPDATE boards SET revision=revision+1 WHERE id=?", board)
	return e
}
