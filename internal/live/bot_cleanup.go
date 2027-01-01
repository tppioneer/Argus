package live

import (
	"database/sql"
	"encoding/json"
	"errors"
	"slices"
	"time"
)

// The removed Bot is a stable job ID. A row identifies one confirmed session,
// never a project, worktree, or live board membership query.
const cleanupSchema = `
CREATE TABLE bot_cleanup(
 bot TEXT NOT NULL REFERENCES project_bots(id), session TEXT NOT NULL,
 batch TEXT NOT NULL, task TEXT NOT NULL, board TEXT NOT NULL,
 state TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '', PRIMARY KEY(bot,session)
);
`

type BotCleanupPreview struct {
	Token, Block   string
	Count, Skipped int
}
type BotCleanup struct {
	ID, Name                                  string
	Total, Pending, Archived, Skipped, Failed int
	Reasons                                   []string
}
type cleanupItem struct {
	ID, Batch, Task string
	Seq             int64
	Skip            bool
}

func (s *Service) PreviewBotCleanup(project, id string, revision int) (BotCleanupPreview, error) {
	var preview BotCleanupPreview
	err := s.removeBot(project, id, revision, "", &preview)
	return preview, err
}
func (s *Service) DeleteBotAndArchive(project, id string, revision int, token string) error {
	if token == "" {
		return stale
	}
	return s.removeBot(project, id, revision, token, nil)
}

// Check both directions of the relationship, including a task's previous
// attempts. Only task identities and session references are needed here.
func (s *Service) cleanupScope(tx *sql.Tx, b ProjectBot) ([]cleanupItem, BotCleanupPreview, error) {
	var plan BotCleanupPreview
	var held bool
	if err := tx.QueryRow("SELECT EXISTS(SELECT 1 FROM bot_tickets WHERE bot=? AND "+openFollowSQL+")", b.ID).Scan(&held); err != nil {
		return nil, plan, err
	}
	if held {
		plan.Block = "请先停止此 Bot 的任务跟进"
	}
	rows, e := tx.Query("SELECT id,data FROM bot_batches WHERE bot=?", b.ID)
	if e != nil {
		return nil, plan, e
	}
	defer rows.Close()
	seen := map[string]bool{}
	items := []cleanupItem{}
	for rows.Next() {
		var batch string
		var raw []byte
		var refs struct {
			Tasks []struct {
				ID, SessionID string
				Previous      []string
			}
		}
		if rows.Scan(&batch, &raw) != nil || json.Unmarshal(raw, &refs) != nil {
			return nil, plan, unavailable
		}
		for _, t := range refs.Tasks {
			for _, id := range append(t.Previous, t.SessionID) {
				if id == "" || seen[id] {
					continue
				}
				a := s.sessions[id]
				if a == nil || a.TaskID == "" || a.TaskID != t.ID || a.BatchID != batch || a.Planner {
					continue
				}
				seen[id] = true
				skip := a.Archived || a.SourceArchived || a.Detached || a.Removed || a.Cleaned
				if skip {
					plan.Skipped++
				} else {
					plan.Count++
					if a.checking || a.archiveBlock() != "" {
						plan.Block = "子会话仍在处理，请先核对会话和待办"
					}
				}
				items = append(items, cleanupItem{id, batch, t.ID, a.seq, skip})
			}
		}
	}
	if e = rows.Err(); e != nil {
		return nil, plan, e
	}
	plan.Token = digest(encode([]any{b.ProjectID, b.ID, b.Revision, items}))
	return items, plan, nil
}

func (s *Service) startCleanup(bot string, items []cleanupItem) {
	var pending []cleanupItem
	for _, it := range items {
		if it.Skip {
			continue
		}
		if a := s.sessions[it.ID]; a != nil {
			a.archiving = true
			a.cleanupBot = bot
		}
		pending = append(pending, it)
	}
	if len(pending) == 0 {
		return
	}
	s.wg.Add(1)
	go func() {
		defer s.wg.Done()
		for _, it := range pending {
			s.mu.Lock()
			a := s.sessions[it.ID]
			if !s.closed && !s.broken {
				s.archiveChild(bot, it, a)
			}
			if a != nil && a.cleanupBot == bot {
				a.archiving = false
				a.cleanupBot = ""
			}
			s.mu.Unlock()
			// Yield between transactions so another conversation can dispatch.
			time.Sleep(8 * time.Millisecond)
		}
	}()
}

func (s *Service) archiveChild(bot string, it cleanupItem, a *session) {
	state, reason := "failed", "会话已变更，请重新核对"
	switch {
	case a == nil || a.TaskID != it.Task || a.BatchID != it.Batch || a.Planner || a.Removed || a.Detached || a.Archived || a.SourceArchived || a.Cleaned:
		state, reason = "skipped", ""
	case a.seq == it.Seq && !a.checking && a.cleanupBot == bot:
		// Exclude our own reservation while checking the original execution gates.
		block := a.executionArchiveBlock()
		if block != "" {
			reason = block
			break
		}
		if err := s.archiveSession(a, true, nil, ""); err == nil {
			return
		}
		reason = "本地归档未完成，请重试"
	}
	if _, e := s.db.Exec("UPDATE bot_cleanup SET state=?,reason=? WHERE bot=? AND session=?", state, reason, bot, it.ID); e != nil {
		s.broken = true
	}
}

// Called inside the same transaction that persists Archived and LocalArchived.
func finishCleanup(tx *sql.Tx, a *session) error {
	var board string
	if e := tx.QueryRow("SELECT board FROM bot_cleanup WHERE bot=? AND session=? AND state='pending'", a.cleanupBot, a.ID).Scan(&board); e != nil {
		return e
	}
	if board != "" {
		result, e := tx.Exec("DELETE FROM board_members WHERE board=? AND subject=?", board, boardKey(a))
		if e != nil {
			return e
		}
		if n, _ := result.RowsAffected(); n > 0 {
			if _, e = tx.Exec("UPDATE boards SET revision=revision+1 WHERE id=?", board); e != nil {
				return e
			}
		}
	}
	_, e := tx.Exec("UPDATE bot_cleanup SET state='archived',reason='' WHERE bot=? AND session=?", a.cleanupBot, a.ID)
	return e
}

func (s *Service) BotCleanups() ([]BotCleanup, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return nil, unavailable
	}
	rows, e := s.db.Query(`SELECT c.bot,json_extract(b.data,'$.Name'),c.state,c.reason FROM bot_cleanup c JOIN project_bots b ON b.id=c.bot ORDER BY c.rowid DESC`)
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	jobs := []BotCleanup{}
	index := map[string]int{}
	for rows.Next() {
		var id, name, state, reason string
		if e = rows.Scan(&id, &name, &state, &reason); e != nil {
			return nil, e
		}
		if _, ok := index[id]; !ok {
			index[id] = len(jobs)
			jobs = append(jobs, BotCleanup{ID: id, Name: name})
		}
		j := &jobs[index[id]]
		j.Total++
		switch state {
		case "pending":
			j.Pending++
		case "archived":
			j.Archived++
		case "skipped":
			j.Skipped++
		case "failed":
			j.Failed++
			if !slices.Contains(j.Reasons, reason) {
				j.Reasons = append(j.Reasons, reason)
			}
		}
	}
	return jobs, rows.Err()
}

func (s *Service) RetryBotCleanup(bot string) error {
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
	rows, e := tx.Query("SELECT session,batch,task FROM bot_cleanup WHERE bot=? AND state='failed' AND NOT EXISTS (SELECT 1 FROM bot_cleanup WHERE bot=? AND state='pending')", bot, bot)
	if e != nil {
		return e
	}
	defer rows.Close()
	var items []cleanupItem
	for rows.Next() {
		var it cleanupItem
		if e = rows.Scan(&it.ID, &it.Batch, &it.Task); e != nil {
			return e
		}
		if a := s.sessions[it.ID]; a != nil {
			if a.archiving || a.checking || a.archiveBlock() != "" {
				return errors.New("会话正在使用，请先处理后重试")
			}
			it.Seq = a.seq
		}
		items = append(items, it)
	}
	if e = rows.Err(); e != nil {
		return e
	}
	if len(items) == 0 {
		return stale
	}
	if _, e = tx.Exec("UPDATE bot_cleanup SET state='pending',reason='' WHERE bot=? AND state='failed'", bot); e != nil {
		return e
	}
	if e = tx.Commit(); e != nil {
		return e
	}
	s.startCleanup(bot, items)
	return nil
}
