package live

import (
	"database/sql"
	"encoding/base64"

	"regexp"
	"strings"
)

var ticketLine = regexp.MustCompile(`(?:^|[^0-9])#?[0-9]{4,}(?:[^0-9]|$)`)

func includes(text string, parts ...string) bool {
	for _, p := range parts {
		if strings.Contains(text, p) {
			return true
		}
	}
	return false
}

func numberedLines(text string) []string {
	var lines []string
	for _, line := range strings.Split(text, "\n") {
		if ticketLine.MatchString(line) {
			lines = append(lines, strings.TrimSpace(line))
		}
	}
	return lines
}
func (s *Service) PostBotMessage(c PlanIntent) (string, error) {
	c.Text = strings.TrimSpace(c.Text)
	if len(c.ID) < 8 || len(c.ID) > 100 || len(c.Text) == 0 || len(c.Text) > 64000 {
		return "", stale
	}
	cmd := Command{Action: "new", Text: c.Text, Files: c.Files}
	if e := cmd.validateFiles(); e != nil {
		return "", e
	}
	s.mu.Lock()
	if s.closed || s.broken {
		s.mu.Unlock()
		return "", unavailable
	}
	prev, done := s.reserveTurn(c.ConversationID)
	grants := s.reserveQueries(c)
	s.mu.Unlock()
	if prev != nil {
		<-prev
	}
	handedOff := false
	defer func() {
		if !handedOff {
			s.mu.Lock()
			s.releaseQueries(grants)
			s.mu.Unlock()
			s.releaseTurn(c.ConversationID, done)
		}
	}()
	s.mu.Lock()
	if s.closed || s.broken {
		s.mu.Unlock()
		return "", unavailable
	}
	var owner, prior string
	if s.db.QueryRow("SELECT bot FROM bot_conversations WHERE removed=0 AND id=?", c.ConversationID).Scan(&owner) != nil || owner != c.BotID {
		s.mu.Unlock()
		return "", stale
	}
	if s.db.QueryRow("SELECT ref FROM bot_messages WHERE id=? AND conversation=? AND body=?", c.ID, c.ConversationID, c.Text).Scan(&prior) == nil {
		s.mu.Unlock()
		return prior, nil
	}
	var b Batch
	if c.BatchID != "" {
		var e error
		b, e = batchFrom(s.db, c.BatchID)
		if e != nil || b.BotID != owner || s.db.QueryRow("SELECT conversation FROM bot_links WHERE batch=? AND conversation=?", b.ID, c.ConversationID).Scan(&prior) != nil {
			s.mu.Unlock()
			return "", stale
		}
	}
	s.mu.Unlock()

	threads, e := s.BotConversations(owner)
	if e != nil {
		return "", e
	}
	var previous string
	var context []string
	var sources []string
	for _, thread := range threads {
		if thread.ID != c.ConversationID {
			continue
		}
		for _, m := range thread.Messages {
			switch m.Kind {
			case "material":
				sources = numberedLines(m.Body)
			case "user", "discussion":
				if m.Kind == "discussion" && m.Ref == "private-query" {
					continue
				}
				if m.Kind == "user" && m.Ref == "" {
					previous = m.Body
				}
				if m.Kind == "user" && len(numberedLines(m.Body)) > 1 {
					sources = numberedLines(m.Body)
				}
				context = append(context, m.Kind+" "+m.Body)
			}
		}
	}
	s.mu.Lock()
	bot, e := s.bot(owner)
	p, pe := s.botProject(bot.ProjectID)
	s.mu.Unlock()
	if e != nil || pe != nil {
		return "", stale
	}
	history := strings.Join(context, "\n")
	if len(history) > 48000 {
		r := []rune(history)
		history = string(r[max(0, len(r)-12000):])
	}
	cmd.Agent = bot.hostID()
	cmd.ID, cmd.ProjectID, cmd.Program, cmd.Directory = c.ID, p.ID, bot.Program, p.Directory
	allowed, grantErr := bot.allowed()
	if grantErr != nil {
		return "", grantErr
	}
	m := &coordinator{allowed: allowed, owner: bot, grants: grants, done: done, host: s, bot: owner, project: p.ID, conversation: c.ConversationID, input: c}
	m.sources = botSources(c.Text)
	if len(sources) > 0 {
		m.prior = sources
	} else if previous != "" {
		m.prior = sourceLines(previous)
	}
	m.snapshot = b
	cmd.Text = m.prompt(history, bot.Host.Prompt)
	temp := Batch{controller: m, BotID: owner, ProjectID: p.ID, ConversationID: c.ConversationID, messageID: c.ID, message: c.Text, discussion: true}
	for _, file := range cmd.Files {
		if file.MIME == "text/plain" {
			v, _ := base64.StdEncoding.DecodeString(file.Data)
			temp.material += strings.Join(numberedLines(string(v)), "\n") + "\n"
		}
	}
	_, e = s.dispatch(cmd, &temp)
	if e != nil {
		return "", e
	}
	handedOff = true
	return c.BatchID, nil
}

func (a *session) plannerText() string {
	for i := len(a.Items) - 1; i >= 0; i-- {
		m := a.Items[i]
		if m.Role != "assistant" || m.Text == "" {
			continue
		}
		if a.ExecutionID != "" && m.ExecutionID == a.ExecutionID && (m.State == "streaming" || m.State == "complete") {
			return m.Text
		}
		if a.ExecutionID == "" && a.states[m.ExecutionID] == "completed" && m.State == "complete" {
			return m.Text
		}
	}
	return ""
}

// The visible stream and final journal entry must agree even if a card is
// confirmed after the planner's last tool call. Read under the service lock.
func (a *session) discussionText(db dbReader) string {
	if m := a.coordinator; m != nil {
		if b, ok := m.cardReceipt(db); ok {
			switch b.State {
			case "running":
				return "已按你确认的范围安排执行，进度见任务卡片。"
			case "done":
				return "你确认的任务已结束，结果见任务卡片。"
			case "approved":
				return "已确认方案，等待开始执行。"
			}
			return "已收到你的确认，任务状态以当前任务卡片为准。"
		}
	}
	return a.plannerText()
}

func (a *session) persistDiscussion(tx *sql.Tx) error {
	if a.coordinator != nil && (a.coordinator.check != nil || a.coordinator.question != nil) {
		return nil
	}
	if m := a.coordinator; m != nil && m.report != nil {
		if a.initialBatch != nil || a.ExecutionID != "" || len(a.states) == 0 {
			return nil
		}
		return m.report.finish(tx, a.plannerText())
	}
	if b := a.initialBatch; b != nil {
		if e := addMessage(tx, b.messageID, b.ConversationID, "user", b.message, ""); e != nil {
			return e
		}
		if strings.TrimSpace(b.material) != "" {
			return addMessage(tx, uid(), b.ConversationID, "material", b.material, "")
		}
		return nil
	}
	if a.ExecutionID != "" || len(a.states) == 0 {
		return nil
	}
	msg := a.discussionText(tx)
	if msg == "" {
		msg = "未取得讨论回复，材料已保留。" + a.Notice
	}
	if m := a.coordinator; m != nil && len(m.grants) > 0 {
		_, err := tx.Exec("INSERT OR IGNORE INTO bot_messages(id,conversation,kind,body,ref) VALUES(?,?,'discussion',?,'private-query')", a.ID, a.Discussion, msg)
		return err
	}
	_, e := tx.Exec("INSERT OR IGNORE INTO bot_messages(id,conversation,kind,body) VALUES(?,?,'discussion',?)", a.ID, a.Discussion, msg)
	return e
}
