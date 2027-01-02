package live

import (
	"encoding/json"
	"slices"
	"strings"
	"time"
	"unicode/utf8"
)

type BoardCard struct {
	Outcome *Ticket `json:",omitempty"`
	Ticket  string  `json:",omitempty"`
	BoardCandidate
	Group, Phase, Summary, Request, Source string
	UnavailableReason                      string `json:",omitempty"`
	Since, Observed                        int64
	Queue                                  int
}
type BoardDelta struct {
	Cursor          string
	Revision, Total int
	Reset           bool
	Upserts         []BoardCard
	Removed         []string
}
type boardCache struct {
	id, cursor string
	seq        int64
	revision   int
	cards      map[string]BoardCard
	keys       []string
}

// ReadBoard has a separate short-lived cursor. Only the visible board needs
// a cache. Reopening or switching clients can always request a fresh snapshot.
func (s *Service) ReadBoard(id, cursor string) (BoardDelta, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	var d BoardDelta
	if s.closed || s.broken {
		return d, unavailable
	}
	prev := s.boardCache
	d.Reset = cursor == "" || prev.id != id || prev.cursor != cursor
	if !d.Reset && prev.seq == s.seq {
		d.Cursor = cursor
		d.Total = len(prev.cards)
		d.Revision = prev.revision
		return d, nil
	}
	next := boardCache{id: id, seq: s.seq, cards: map[string]BoardCard{}}
	if s.db.QueryRow("SELECT revision FROM boards WHERE id=?", id).Scan(&next.revision) != nil {
		return d, changedBoard
	}
	err := s.visitBoardMembers(id, func(_ string, c BoardCard) {
		key := c.Key
		next.cards[key] = c
		next.keys = append(next.keys, key)
		if d.Reset || prev.cards[key] != c {
			d.Upserts = append(d.Upserts, c)
		}
	})
	if err != nil {
		return d, err
	}
	if !d.Reset {
		for _, k := range prev.keys {
			if _, ok := next.cards[k]; !ok {
				d.Removed = append(d.Removed, k)
			}
		}
	}
	next.cursor = prev.cursor
	if d.Reset || len(d.Upserts)+len(d.Removed) > 0 || next.revision != prev.revision {
		next.cursor = uid()
	}
	s.boardCache = next
	d.Cursor = next.cursor
	d.Total = len(next.cards)
	d.Revision = next.revision
	return d, nil
}

// BoardCounts does not consume the active board cursor or return message text.
func (s *Service) BoardCounts() (map[string]map[string]int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return nil, unavailable
	}
	totals := map[string]map[string]int{}
	err := s.visitBoardMembers("", func(id string, c BoardCard) {
		if totals[id] == nil {
			totals[id] = map[string]int{"done": 0, "run": 0, "wait": 0, "other": 0}
		}
		totals[id][c.Group]++
	})
	if err != nil {
		return nil, err
	}
	rows, err := s.db.Query("SELECT board FROM bot_boards")
	if err != nil {
		return nil, err
	}
	var ids []string
	defer rows.Close()
	for rows.Next() {
		var id string
		if err = rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	if err = rows.Err(); err != nil {
		return nil, err
	}
	for _, id := range ids {
		v, e := s.botBoard(id, "", false)
		if e != nil {
			return nil, e
		}
		groups := map[string]int{"done": 0, "run": 0, "wait": 0, "other": 0, "recent": len(v.Recent)}
		for _, t := range v.Recent {
			groups["done"] += t.Done
			groups["run"] += t.Running
			groups["wait"] += t.Waiting
			groups["other"] += t.Total - t.Done - t.Running - t.Waiting
		}
		totals[id] = groups
	}
	return totals, nil
}

func (s *Service) visitBoardMembers(id string, visit func(string, BoardCard)) error {
	query := `SELECT m.board,m.subject,coalesce(i.data,''),coalesce(json_extract(p.data,'$.Updated'),0)
 FROM board_members m
 LEFT JOIN session_index i ON i.id=substr(m.subject,3) AND substr(m.subject,1,2)='i/'
 LEFT JOIN project_subscriptions p ON p.project=i.project`
	var args []any
	if id != "" {
		query += " WHERE m.board=? ORDER BY m.slot"
		args = append(args, id)
	}
	rows, err := s.db.Query(query, args...)
	if err != nil {
		return err
	}
	defer rows.Close()
	names := map[string]string{}
	hidden := map[string]bool{}
	for _, p := range s.projects {
		hidden[p.ID] = p.Hidden
		if !p.Hidden {
			names[p.ID] = p.Name
		}
	}
	locals := map[string]*session{}
	for _, a := range s.sessions {
		if a.Imported && !a.Planner {
			locals[boardKey(a)] = a
		}
	}
	for rows.Next() {
		var board, key, raw string
		var syncedAt int64
		if rows.Scan(&board, &key, &raw, &syncedAt) != nil {
			return unavailable
		}
		var idx IndexItem
		if raw != "" && json.Unmarshal([]byte(raw), &idx) != nil {
			return unavailable
		}
		a := locals[key]
		if sid, ok := strings.CutPrefix(key, "s/"); ok {
			a = s.sessions[sid]
		}
		c := BoardCard{Group: "other", Phase: "不可用", Source: "unavailable"}
		c.Key = key
		c.Title = "会话暂不可用"
		project := idx.ListProjectID
		if project == "" || s.projectRemoved(project) {
			project = idx.Project
		}
		if a != nil {
			project = a.ListProjectID
			if project == "" || s.projectRemoved(project) {
				project = a.ProjectID
			}
		}
		switch {
		case s.projectRemoved(idx.Project) || a != nil && s.projectRemoved(a.ProjectID):
			c.UnavailableReason = "record"
		case idx.Removed || a != nil && a.Removed:
			c.UnavailableReason = "removed"
		case a != nil && a.Detached:
			c.UnavailableReason = "detached"
		case a != nil && a.SourceArchived || a == nil && idx.SourceArchived:
			c.UnavailableReason = "sourceArchived"
		case a != nil && a.Archived || a == nil && idx.LocalArchive:
			c.UnavailableReason = "archived"
		case hidden[project]:
			c.UnavailableReason = "hidden"
		case names[project] == "":
			c.UnavailableReason = "record"
		case a != nil && !a.Planner && (idx.Project == "" || idx.Project == a.ProjectID):
			c = a.boardCard(key, project, names[project], idx.Updated, id != "")
		case a == nil && idx.ID != "":
			if idx.Alias != "" {
				idx.Title = idx.Alias
			}
			c.BoardCandidate = BoardCandidate{key, project, names[project], idx.Title, idx.Agent, "", idx.ID, idx.Updated}
			c.Source = "index"
		default:
			c.UnavailableReason = "record"
		}
		if c.Source == "index" {
			// Idle describes work in Argus only. A bound thread may already
			// contain historical messages, but they aren't local task progress.
			c.Phase = "空闲"
			c.Observed = syncedAt
			c.Summary = ""
		}
		visit(board, c)
	}
	return rows.Err()
}

// Short display text only. Never send attachments, tool parameters or answers.
func brief(text string) string {
	if len(text) > 480 {
		text = text[:480]
		for len(text) > 0 && !utf8.ValidString(text) {
			text = text[:len(text)-1]
		}
	}
	text = strings.Join(strings.Fields(text), " ")
	if r := []rune(text); len(r) > 120 {
		return string(r[:120]) + "…"
	}
	return text
}
func (a *session) boardCard(key, project, name string, indexTime int64, includeSummary bool) BoardCard {
	c := BoardCard{BoardCandidate: BoardCandidate{key, project, name, a.Title, nativeProduct(a.Installation.Agent), a.ID, "", a.Activity}, Group: "other", Phase: "空闲", Queue: len(a.Queue), Source: "local", Observed: a.observation.At}
	current := a.ExecutionID
	for i := len(a.Items) - 1; includeSummary && i >= 0; i-- {
		m := a.Items[i]
		if (current == "" || current == m.ExecutionID) && (m.Role == "user" || m.Role == "assistant") && m.Text != "" {
			c.Summary = brief(m.Text)
			break
		}
	}
	if a.PendingNative {
		c.Phase = "待核实"
		return c
	}
	if current != "" {
		for i := len(a.Decisions) - 1; i >= 0; i-- {
			d := a.Decisions[i]
			if d.ExecutionID != current || !d.Blocking {
				continue
			}
			if d.State != "pending" && d.State != "submitted" && !(d.State == "delivered" && a.observation.Receipt == d.ID) {
				continue
			}
			c.Group = "wait"
			c.Since = d.WaitingSince
			c.Phase = "等待回执"
			if d.State == "pending" {
				c.Request = d.ID
				c.Phase = "等待回复"
				if d.Permission {
					c.Phase = "等待许可"
				} else if d.Kind != "question" {
					c.Phase = "等待审批"
				}
			}
			if includeSummary && len(d.Questions) > 0 {
				c.Summary = brief(d.Questions[0].Question)
			}
			return c
		}
	}
	switch a.State {
	case "connecting", "starting", "running", "stopping", "applying", "testing", "delivering":
		if current != "" {
			c.Group = "run"
			c.Phase = "进行中"
			if a.State == "stopping" {
				c.Phase = "停止中"
			} else if a.State == "connecting" || a.State == "starting" {
				c.Phase = "启动中"
			}
			return c
		}
	case "waiting_model":
		c.Phase = "等待模型"
		return c
	}
	if c.Queue > 0 {
		c.Phase = "排队中"
		if a.Paused {
			c.Phase = "排队已暂停"
		}
		return c
	}
	if r := a.WorkerReview; r != nil && a.TaskID != "" && current == "" {
		if includeSummary && r.Note != "" {
			c.Summary = brief(r.Note)
		}
		switch {
		case r.Pending == "observe":
			c.Group, c.Phase = "run", "正在核对执行证据"
		case r.Validation == "failed":
			c.Phase = "验证未通过"
		case r.Delivery == "done" && r.MR != "":
			c.Group, c.Phase = "done", "已创建 MR"
		case r.Delivery == "done" && r.Push != "":
			c.Group, c.Phase = "done", "已推送"
		case r.Delivery == "done":
			c.Group, c.Phase = "done", "已提交"
		case r.Delivery != "none" && r.Delivery != "":
			c.Phase = "交付待核实"
		case r.Validation == "passed":
			c.Group, c.Phase = "done", "验证通过"
		case r.Validation == "reported":
			c.Phase = "仅执行者报告"
		case r.Validation == "unavailable" || r.Validation == "unconfirmed":
			c.Phase = "验证待核实"
		case r.Validation == "not_run" && r.Edited:
			c.Phase = "待验证"
		}
		if c.Phase != "空闲" {
			return c
		}
	}
	if a.NativeState == "missing" || a.NativeState == "unavailable" {
		c.Phase = "暂不可用"
		c.UnavailableReason = a.NativeReason
		if c.UnavailableReason == "" {
			c.UnavailableReason = a.NativeState
		}
		return c
	}
	if a.Imported && a.NativeState == "deleted" {
		c.Phase = "待核实"
		return c
	}
	if a.Imported && (a.observation.ID == "" || indexTime > a.observation.At) {
		c.Source = "index"
		c.Activity = max(c.Activity, indexTime)
		return c
	}
	switch a.observation.State {
	case "completed":
		c.Group = "done"
		c.Phase = "已完成"
	case "stopped", "interrupted":
		c.Phase = "已停止"
	case "failed":
		c.Phase = "执行失败"
	case "disconnected", "unverified":
		c.Phase = "待核实"
	}
	return c
}

type turnObservation struct {
	ID, State, Receipt string
	At                 int64
}

func (a *session) observeTurn(id, state string) {
	if id == "" || id != a.ExecutionID {
		return
	}
	if !slices.Contains([]string{"completed", "failed", "stopped", "interrupted", "disconnected", "unverified"}, state) {
		return
	}
	if state == "completed" && a.State == "stopping" {
		state = "stopped"
	}
	a.observation = turnObservation{ID: id, State: state, At: time.Now().UnixMilli()}
}

// Rebuild only the most recent local conversation result, never an enqueue
// or a different command's verification receipt. Replayed native text alone
// does not constitute a terminal result.
func (s *Service) restoreObservedTurns() error {
	rows, err := s.db.Query(`SELECT execution_id,session_id,state FROM executions
 WHERE state IN ('completed','failed','stopped','interrupted','disconnected','unverified') ORDER BY rowid DESC`)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var id, sid, state string
		if err = rows.Scan(&id, &sid, &state); err != nil {
			return err
		}
		a := s.sessions[sid]
		if a == nil || a.observation.ID != "" {
			continue
		}
		for i := len(a.Items) - 1; i >= 0; i-- {
			it := a.Items[i]
			if it.Role != "user" && it.Role != "assistant" {
				continue
			}
			if it.ExecutionID == id {
				a.observation = turnObservation{ID: id, State: state, At: a.Activity}
			}
			break
		}
	}
	return rows.Err()
}
