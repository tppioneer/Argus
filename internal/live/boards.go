package live

import (
	"database/sql"
	"errors"
	"slices"
	"strings"
)

const boardSchema = `
CREATE TABLE boards(id TEXT PRIMARY KEY, name TEXT NOT NULL, view TEXT NOT NULL, revision INTEGER NOT NULL);
CREATE TABLE board_members(board TEXT NOT NULL REFERENCES boards(id), subject TEXT NOT NULL, slot INTEGER NOT NULL, PRIMARY KEY(board,subject));
CREATE INDEX board_subject ON board_members(subject);
`

type Board struct {
	ID, Name, View     string
	BotID, ProjectName string
	Revision           int
	Members            []string
}
type BoardCandidate struct {
	Key, Project, ProjectName, Title, Agent, Session, Index string
	Activity                                                int64
}

// Native members keep the same key before and after opening an indexed row.
// The existing native_bindings table owns the mapping to the local session.
func boardKey(a *session) string {
	if a.Imported && a.Namespace != "" && a.Thread != "" {
		return "i/" + indexKey(a.Installation.Agent, a.Namespace, a.Thread)
	}
	return "s/" + a.ID
}

func mergeBoardSubject(tx *sql.Tx, a *session) error {
	old, key := "s/"+a.ID, boardKey(a)
	if old == key {
		return nil
	}
	if _, err := tx.Exec("UPDATE boards SET revision=revision+1 WHERE id IN (SELECT board FROM board_members WHERE subject=?)", old); err != nil {
		return err
	}
	if _, err := tx.Exec(`INSERT INTO board_members SELECT board,?,slot FROM board_members WHERE subject=?
 ON CONFLICT(board,subject) DO UPDATE SET slot=min(slot,excluded.slot)`, key, old); err != nil {
		return err
	}
	_, err := tx.Exec("DELETE FROM board_members WHERE subject=?", old)
	return err
}
func (s *Service) ListBoards() ([]Board, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return nil, unavailable
	}
	rows, err := s.db.Query(`SELECT b.id,b.name,b.view,b.revision,coalesce(m.subject,''),coalesce(x.bot,''),coalesce(p.project,'') FROM boards b LEFT JOIN bot_boards x ON x.board=b.id LEFT JOIN project_bots p ON p.id=x.bot
 LEFT JOIN board_members m ON m.board=b.id ORDER BY b.rowid,m.slot`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	result := []Board{}
	for rows.Next() {
		var b Board
		var key string
		if err = rows.Scan(&b.ID, &b.Name, &b.View, &b.Revision, &key, &b.BotID, &b.ProjectName); err != nil {
			return nil, err
		}
		if len(result) == 0 || result[len(result)-1].ID != b.ID {
			if b.BotID != "" {
				for _, p := range s.projects {
					if p.ID == b.ProjectName {
						b.ProjectName = p.Name
						break
					}
				}
			}
			b.Members = []string{}
			result = append(result, b)
		}
		last := &result[len(result)-1]
		if key != "" {
			last.Members = append(last.Members, key)
		}
	}
	return result, rows.Err()
}

func (s *Service) BoardCandidates() ([]BoardCandidate, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.boardCandidates()
}
func (s *Service) boardCandidates() ([]BoardCandidate, error) {
	v, err := s.subscriptionView()
	if err != nil {
		return nil, err
	}
	projects := map[string]string{}
	for _, p := range s.projects {
		if !p.Hidden {
			projects[p.ID] = p.Name
		}
	}
	rows := []BoardCandidate{}
	seen := map[string]bool{}
	for _, id := range s.order {
		a := s.sessions[id]
		if a == nil || a.Planner || a.Archived || a.Detached || s.projectRemoved(a.ProjectID) {
			continue
		}
		project := a.ListProjectID
		if project == "" || s.projectRemoved(project) {
			project = a.ProjectID
		}
		key := boardKey(a)
		if projects[project] == "" || seen[key] {
			continue
		}
		seen[key] = true
		rows = append(rows, BoardCandidate{key, project, projects[project], a.Title, nativeProduct(a.Installation.Agent), id, "", a.Activity})
	}
	for _, r := range v.Rows {
		if r.ListProjectID != "" {
			r.Project = r.ListProjectID
		}
		key := "i/" + r.ID
		if r.Session != "" || seen[key] || projects[r.Project] == "" {
			continue
		}
		rows = append(rows, BoardCandidate{key, r.Project, projects[r.Project], r.Title, r.Agent, "", r.ID, r.Updated})
	}
	return rows, nil
}

var changedBoard = errors.New("台面已更新，请重新打开后再试")

// One compare-and-swap covers renaming, layout preference and membership.
func (s *Service) SaveBoard(b Board) (Board, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return Board{}, unavailable
	}
	b.BotID, b.ProjectName = "", ""
	if b.ID != "" {
		var owner string
		err := s.db.QueryRow("SELECT bot FROM bot_boards WHERE board=?", b.ID).Scan(&owner)
		if err == nil {
			if len(b.Members) > 0 {
				return Board{}, changedBoard
			}
			bot, e := s.bot(owner)
			if e != nil {
				return Board{}, e
			}
			b.BotID = owner
			b.Name = bot.Name
			for _, p := range s.projects {
				if p.ID == bot.ProjectID {
					b.ProjectName = p.Name
				}
			}
		} else if err != sql.ErrNoRows {
			return Board{}, err
		}
	}
	b.Name = strings.TrimSpace(b.Name)
	if b.Name == "" || b.BotID == "" && len([]rune(b.Name)) > 40 || !slices.Contains([]string{"auto", "full", "compact", "group", "list"}, b.View) {
		return Board{}, errors.New("请核对台面名称和视图")
	}
	allowed := map[string]bool{}
	if len(b.Members) > 0 {
		rows, err := s.boardCandidates()
		if err != nil {
			return Board{}, err
		}
		for _, c := range rows {
			allowed[c.Key] = true
		}
	}
	tx, err := s.db.Begin()
	if err != nil {
		return Board{}, err
	}
	defer tx.Rollback()
	if b.ID == "" {
		b.ID = uid()
		b.Revision = 1
		if _, err = tx.Exec("INSERT INTO boards VALUES(?,?,?,1)", b.ID, b.Name, b.View); err != nil {
			return Board{}, err
		}
	} else {
		err = tx.QueryRow("UPDATE boards SET name=?,view=?,revision=revision+1 WHERE id=? AND revision=? RETURNING revision", b.Name, b.View, b.ID, b.Revision).Scan(&b.Revision)
		if err != nil {
			return Board{}, changedBoard
		}
	}
	members := []string{}
	seen := map[string]bool{}
	for _, key := range b.Members {
		if seen[key] {
			continue
		}
		if !allowed[key] {
			var present int
			if tx.QueryRow("SELECT 1 FROM board_members WHERE board=? AND subject=?", b.ID, key).Scan(&present) != nil {
				return Board{}, changedBoard
			}
		}
		members = append(members, key)
		seen[key] = true
	}
	if _, err = tx.Exec("DELETE FROM board_members WHERE board=?", b.ID); err != nil {
		return Board{}, err
	}
	for i, k := range members {
		if _, err = tx.Exec("INSERT INTO board_members VALUES(?,?,?)", b.ID, k, i); err != nil {
			return Board{}, err
		}
	}
	b.Members = members
	s.boardCache = boardCache{}
	return b, tx.Commit()
}

func (s *Service) DeleteBoard(id string, revision int) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return unavailable
	}
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err = tx.Exec("DELETE FROM bot_boards WHERE board=?", id); err != nil {
		return err
	}
	if _, err = tx.Exec("DELETE FROM board_members WHERE board=?", id); err != nil {
		return err
	}
	if tx.QueryRow("DELETE FROM boards WHERE id=? AND revision=? RETURNING id", id, revision).Scan(&id) != nil {
		return changedBoard
	}
	s.boardCache = boardCache{}
	return tx.Commit()
}
