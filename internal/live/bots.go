package live

import (
	"database/sql"
	"encoding/json"
	"errors"
	"strings"
)

const botSchema = `
CREATE TABLE project_bots(id TEXT PRIMARY KEY,project TEXT NOT NULL REFERENCES live_projects(id),revision INTEGER NOT NULL,data TEXT NOT NULL);
`

type BotRole struct{ Prompt, MCP string }
type BotExample struct {
	Title, Text, Icon string
	Hidden            bool
}
type ProjectBot struct {
	Execution                    ExecutionPolicy
	Binding                      WorkerBinding
	NativeGroup                  bool                `json:",omitempty"`
	HostModel                    string              `json:",omitempty"`
	WorkerPools                  map[string][]string `json:",omitempty"`
	HostAgent                    string              `json:",omitempty"`
	Tools                        []BotTool           `json:",omitempty"`
	ToolRevision                 int                 `json:",omitempty"`
	BoardID                      string              `json:",omitempty"` // hydrated for navigation, not stored with the settings
	Removed                      bool                `json:",omitempty"`
	Limit                        int
	ID, Name, ProjectID, Program string
	Host, Worker                 BotRole
	Examples                     []BotExample
	Revision                     int
}

func (s *Service) botProject(id string) (Project, error) {
	for _, p := range s.projects {
		if p.ID == id {
			_, err := s.bind(p.ID, p.Directory)
			return p, err
		}
	}
	return Project{}, stale
}
func (s *Service) bot(id string) (ProjectBot, error) {
	var b ProjectBot
	var raw []byte
	if s.db.QueryRow("SELECT data FROM project_bots WHERE id=?", id).Scan(&raw) != nil || json.Unmarshal(raw, &b) != nil || b.Removed {
		return b, stale
	}
	return b, nil
}
func (s *Service) ProjectBots() ([]ProjectBot, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return nil, unavailable
	}
	rows, err := s.db.Query("SELECT p.data,coalesce(x.board,'') FROM project_bots p LEFT JOIN bot_boards x ON x.bot=p.id ORDER BY p.rowid DESC")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []ProjectBot{}
	for rows.Next() {
		var raw []byte
		var b ProjectBot
		var board string
		if rows.Scan(&raw, &board) != nil || json.Unmarshal(raw, &b) != nil {
			return nil, unavailable
		}
		b.BoardID = board
		if b.Removed {
			continue
		}
		if b.Limit == 0 {
			b.Limit = 3
		}
		out = append(out, b)
	}
	return out, rows.Err()
}
func (s *Service) SaveBot(input ProjectBot) (ProjectBot, error) {
	return s.saveBot(input, nil)
}
func (s *Service) saveBot(input ProjectBot, work *WorkScope) (ProjectBot, error) {
	if input.Revision == 0 {
		input.NativeGroup = true
		input.Execution = ExecutionPolicy{}
		info, err := s.InspectAgent(input.hostID(), input.Program, false)
		if err != nil || info.Path == "" || !controllerSupported(info.Agent, info.Version) || info.Agent == "codex" && (!info.Features.ReadOnly || !info.Features.Text) || info.Agent != "codex" && (!info.Usable() || !info.Features.WorkerTools) {
			return ProjectBot{}, errors.New("请先在设置中核对主控 Agent 的连接与隔离能力")
		}
		if err := input.validateModels(); err != nil {
			return ProjectBot{}, err
		}
		input.Program = info.Path
		if err = s.resolveBinding(&input); err != nil {
			return ProjectBot{}, err
		}
		input.ToolRevision = 1
		input.Host.MCP = ""
		if _, err := input.allowed(); err != nil {
			return ProjectBot{}, err
		}
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return ProjectBot{}, unavailable
	}
	b := input
	b.BoardID = ""
	if input.Revision != 0 {
		current, err := s.bot(input.ID)
		if err != nil || current.Revision != input.Revision {
			return ProjectBot{}, stale
		}
		b = current
		b.Examples = input.Examples
	}
	if _, err := s.botProject(b.ProjectID); err != nil {
		return ProjectBot{}, err
	}
	b.Name = strings.TrimSpace(b.Name)
	if b.Name == "" || len(encode(b)) > 64000 {
		return ProjectBot{}, errors.New("请输入 Bot 名称并精简配置")
	}
	for _, x := range b.Examples {
		if strings.TrimSpace(x.Title) == "" || strings.TrimSpace(x.Text) == "" {
			return ProjectBot{}, errors.New("请填写示例标题和内容")
		}
	}
	if b.Revision == 0 {
		b.ID = uid()
		b.Removed = false
		if b.Limit == 0 {
			b.Limit = 3
		}
		if b.Limit < 1 || b.Limit > 8 {
			return ProjectBot{}, errors.New("并发数需在 1 到 8 之间")
		}
	}
	b.Revision++
	tx, err := s.db.Begin()
	if err != nil {
		return ProjectBot{}, err
	}
	defer tx.Rollback()
	result, err := tx.Exec("INSERT INTO project_bots VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,data=excluded.data WHERE project_bots.revision=excluded.revision-1", b.ID, b.ProjectID, b.Revision, string(encode(b)))
	if err != nil {
		return ProjectBot{}, unavailable
	}
	if n, _ := result.RowsAffected(); n != 1 {
		return ProjectBot{}, stale
	}
	if input.Revision == 0 {
		if b.BoardID, err = ensureBotBoard(tx, b); err != nil {
			return ProjectBot{}, err
		}
	}
	if input.Revision != 0 {
		if err = tx.QueryRow("SELECT coalesce((SELECT board FROM bot_boards WHERE bot=?),'')", b.ID).Scan(&b.BoardID); err != nil {
			return ProjectBot{}, err
		}
	}
	if work != nil {
		topic := uid()
		if _, err = tx.Exec("INSERT INTO bot_conversations(id,bot,title) VALUES(?,?,?)", topic, b.ID, "主动工作"); err != nil {
			return ProjectBot{}, err
		}
		if err = storeWork(tx, b.ID, topic, 1, *work); err != nil {
			return ProjectBot{}, err
		}
	}
	return b, tx.Commit()
}

// Keep foreign keys and audit receipts. Only the owner and its conversations
// leave navigation, atomically with removing the drafts.
func (s *Service) DeleteBot(project, id string, revision int) error {
	return s.removeBot(project, id, revision, "", nil)
}
func (s *Service) removeBot(project, id string, revision int, token string, preview *BotCleanupPreview) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return unavailable
	}
	b, e := s.bot(id)
	if e != nil || b.ProjectID != project || b.Revision != revision {
		return stale
	}
	tx, e := s.db.Begin()
	if e != nil {
		return e
	}
	defer tx.Rollback()
	if e = s.checkBotRemoval(tx, id); e != nil {
		if preview != nil {
			preview.Block = e.Error()
			return nil
		}
		return e
	}
	var items []cleanupItem
	if preview != nil || token != "" {
		scope, plan, err := s.cleanupScope(tx, b)
		if err != nil {
			return err
		}
		if preview != nil {
			*preview = plan
			return nil
		}
		if token != plan.Token || plan.Block != "" || plan.Count == 0 {
			return errors.New("子会话范围已变化，请重新打开删除确认")
		}
		items = scope
		var board string
		if e = tx.QueryRow("SELECT coalesce((SELECT board FROM bot_boards WHERE bot=?),'')", id).Scan(&board); e != nil {
			return e
		}
		for _, it := range items {
			state := "pending"
			if it.Skip {
				state = "skipped"
			}
			if _, e = tx.Exec("INSERT INTO bot_cleanup(bot,session,batch,task,board,state) VALUES(?,?,?,?,?,?)", id, it.ID, it.Batch, it.Task, board, state); e != nil {
				return e
			}
		}
	}
	if e = s.detachBotBoard(tx, id); e != nil {
		return e
	}
	b.Removed = true
	b.Revision++
	if _, e = tx.Exec("UPDATE bot_conversations SET removed=1,draft='',revision=revision+1 WHERE bot=?", id); e != nil {
		return e
	}
	if _, e = tx.Exec("UPDATE project_bots SET revision=?, data=? WHERE id=?", b.Revision, string(encode(b)), id); e != nil {
		return e
	}
	if e = tx.Commit(); e != nil {
		return e
	}
	s.startCleanup(id, items)
	return nil
}

func (s *Service) checkBotRemoval(tx *sql.Tx, id string) error {
	var held bool
	if err := tx.QueryRow("SELECT EXISTS(SELECT 1 FROM bot_tickets WHERE bot=? AND "+openFollowSQL+")", id).Scan(&held); err != nil {
		return err
	}
	if held {
		return errors.New("请先停止此 Bot 的任务跟进")
	}
	rows, e := tx.Query("SELECT id FROM bot_conversations WHERE bot=?", id)
	if e != nil {
		return e
	}
	defer rows.Close()
	owned := map[string]bool{}
	for rows.Next() {
		var topic string
		if e = rows.Scan(&topic); e != nil {
			return e
		}
		owned[topic] = true
		if s.turnTail[topic] != nil {
			return errors.New("主控正在处理对话，请结束后再删除")
		}
	}
	if e = rows.Err(); e != nil {
		return e
	}
	for _, a := range s.sessions {
		if a.BatchID == "" && !owned[a.Discussion] || a.ExecutionID == "" && !a.waiting() && len(a.Queue) == 0 && !a.shipping() {
			continue
		}
		var worker bool
		if e = tx.QueryRow("SELECT EXISTS(SELECT 1 FROM bot_batches WHERE id=? AND bot=?)", a.BatchID, id).Scan(&worker); e != nil {
			return e
		}
		if worker || owned[a.Discussion] {
			return errors.New("仍有运行中或待确认的子会话，请先处理")
		}
	}
	var active, wakes int
	if e = tx.QueryRow(`SELECT (SELECT count(*) FROM bot_batches WHERE bot=? AND coalesce(json_extract(data,'$.State'),'') NOT IN ('done','cancelled')),
 (SELECT count(*) FROM bot_wakes w JOIN bot_conversations c ON c.id=w.conversation WHERE c.bot=? AND w.state IN ('pending','ready','started'))`, id, id).Scan(&active, &wakes); e != nil {
		return e
	}
	if active > 0 {
		return errors.New("还有未结束的批次，请先在项目任务中完成或取消")
	}
	if wakes > 0 {
		return errors.New("主控正在等待汇总，请完成汇总后再删除")
	}
	return nil
}
