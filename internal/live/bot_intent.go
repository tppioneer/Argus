package live

import (
	"database/sql"
	"encoding/base64"
	"errors"
	"regexp"
	"strings"
)

var ticketLine = regexp.MustCompile(`(?:^|[^0-9])#?[0-9]{4,}(?:[^0-9]|$)`)

// Only a stand-alone instruction from the composer may confirm a reviewed plan.
var startInstruction = regexp.MustCompile(`^(?:请|帮我)?\s*(?:(?:确认|同意)(?:下发|派发|执行|委派|分工并执行|方案并执行)(?:[，,、。\s]*(?:并)?开始(?:执行|分析|派发))?|(?:确认并?|按(?:当前)?方案)?开始(?:执行|分析|派发)|按(?:当前)?方案执行|下发任务|派发任务|继续派发)[。！!]*$`)
var requestDelegation = regexp.MustCompile(`(?i)(?:安排|指派|让|委派|交给|派发给?|下发给?|调用|启动|使用)\s*(?:多个|一个|几个|独立的?)?\s*子\s*(?:agent|代理|智能体)`)
var explicitRead = regexp.MustCompile(`^(请|帮我|麻烦)?(安排|委派|派|请|追加|另外|再)?\s*(子\s*Agent|子代理|独立)?\s*(只读)?(排查|分析|查一下|调查|检查|查找)`)

func includes(text string, parts ...string) bool {
	for _, p := range parts {
		if strings.Contains(text, p) {
			return true
		}
	}
	return false
}

// Only the user's current instruction can authorize a single read. Text quoted
// from files, history or generated plans is never fed to this predicate.
func classifyBotInput(text string, reviewing bool) string {
	if includes(text, "不要", "别派", "先不", "暂不", "只聊", "仅讨论", "先看看", "是否重复", "有没有重复", "相似") {
		return "discuss"
	}
	if startInstruction.MatchString(text) {
		return "start"
	}
	if len(numberedLines(text)) > 1 {
		return "plan"
	}
	if requestDelegation.MatchString(text) && !explicitRead.MatchString(text) {
		return "plan"
	}
	if includes(text, "进度", "结论", "待答", "完成了", "等我", "需要我", "还有哪些", "依据", "状态", "结果如何") {
		return "query"
	}
	if includes(text, "也看一下", "补充", "补到", "加到", "顺便") {
		return "clarify"
	}
	if includes(text, "分工", "拆分", "分组", "拟个计划", "安排一下", "调整方案") || reviewing && includes(text, "合并", "暂缓", "先做", "改成") {
		return "plan"
	}
	if includes(text, "修改", "重构", "修复", "重写", "提交", "推送", "执行命令", "测试一下") {
		return "propose"
	}
	if !includes(text, "?", "？", "\n", "不", "别", "如果", "能否", "是否", "假设", "示例", "可能", "取消", "；", ";") && explicitRead.MatchString(text) && len(ticketLine.FindAllStringIndex(text, -1)) == 1 {
		return "read"
	}
	if requestDelegation.MatchString(text) {
		return "plan"
	}
	return "discuss"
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
	var owner, prior string
	if s.db.QueryRow("SELECT bot FROM bot_conversations WHERE id=?", c.ConversationID).Scan(&owner) != nil || owner != c.BotID {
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
	kind := classifyBotInput(c.Text, b.State == "review")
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
				if m.Kind == "user" && !startInstruction.MatchString(m.Body) && m.Ref == "" {
					previous = m.Body
				}
				if m.Kind == "user" && len(numberedLines(m.Body)) > 1 {
					sources = numberedLines(m.Body)
				}
				context = append(context, m.Kind+" "+m.Body)
			}
		}
	}
	switch kind {
	case "start":
		if len(c.Files) != 0 {
			return "", errors.New("请先核对附件与分工，再单独发送确认指令")
		}
		switch b.State {
		case "review":
			_, err := s.approvePlan(Approval{BatchID: b.ID, Revision: c.Revision, Mode: "read", Start: true, Deferred: c.Deferred, Workers: c.Workers}, &c)
			return b.ID, err
		case "approved", "paused":
			if b.Mode != "read" {
				return s.recordReply(c, "query", "本版包含额外授权，请在分工卡上核对后启动。", b.ID)
			}
			_, err := s.controlBatch(BatchAction{BatchID: b.ID, Revision: c.Revision, Action: "start"}, &c)
			return b.ID, err
		case "planning":
			return s.recordReply(c, "query", "正在拟定分工，待方案生成后请确认所选任务。", b.ID)
		case "incomplete":
			return s.PlanBot(c)
		case "":
			if len(sources) > 0 {
				previous = strings.Join(sources, "\n")
			}
			if previous == "" {
				return s.recordReply(c, "query", "请先发来任务目标或问题单，我会拟定分工供确认。", "")
			}
			c.instruction, c.Text = c.Text, previous
			return s.PlanBot(c)
		default:
			answer, _ := describeTasks([]Batch{b}, c.Text)
			return s.recordReply(c, "query", answer, b.ID)
		}
	case "plan":
		if b.Authorization != "" {
			c.BatchID = ""
			c.Revision = 0
		}
		if c.BatchID == "" && len(numberedLines(c.Text)) < 2 && len(sources) > 0 {
			c.instruction = c.Text
			c.Text = strings.Join(sources, "\n")
		}
		return s.PlanBot(c)
	case "read":
		if len(c.Files) == 0 {
			return s.delegateRead(c)
		}
	case "query", "clarify", "propose":
		list, e := s.BotBatches(owner)
		if e != nil {
			return "", e
		}
		answer, ref := describeTasks(list, c.Text)
		if kind == "clarify" {
			answer = "要补到哪一项？请指定原任务，尚未投递。"
			var candidates []FollowRequest
			for _, row := range list {
				for _, t := range row.Tasks {
					if t.SessionID != "" && row.references(t, c.Text) {
						candidates = append(candidates, FollowRequest{c.ID, c.ConversationID, row.ID, t.ID, t.ExecutionID, t.SessionID, c.Text, row.Revision})
					}
				}
			}
			if len(candidates) == 1 {
				_, err := s.FollowBotTask(candidates[0])
				return c.BatchID, err
			}
		}
		if kind == "propose" {
			answer = "已记录修改意向。请先核对要修改的任务和范围，尚未授权执行。"
		}
		if kind != "query" {
			ref = c.BatchID
		}
		return s.recordReply(c, kind, answer, ref)
	}
	// The isolated text role may discuss supplied material, never call dispatch tools.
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
	cmd.ID, cmd.ProjectID, cmd.Program, cmd.Directory = c.ID, p.ID, bot.Program, p.Directory
	cmd.Text = "仅讨论用户提供的材料与描述，区分相似线索和工程事实，直接输出回复正文。禁止执行任务、声称已查证或已派发。实际分工与派发由宿主处理。" + bot.Host.Prompt + "\n此前对话：" + history + "\n本次：" + c.Text
	temp := Batch{BotID: owner, ProjectID: p.ID, ConversationID: c.ConversationID, messageID: c.ID, message: c.Text, discussion: true}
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
	return c.BatchID, nil
}

func (s *Service) recordReply(c PlanIntent, kind, body, ref string) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return "", unavailable
	}
	tx, e := s.db.Begin()
	if e != nil {
		return "", e
	}
	defer tx.Rollback()
	if e = addMessage(tx, c.ID, c.ConversationID, "user", c.Text, c.BatchID); e != nil {
		return "", e
	}
	if e = addMessage(tx, uid(), c.ConversationID, kind, body, ref); e != nil {
		return "", e
	}
	return c.BatchID, tx.Commit()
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
func (a *session) persistDiscussion(tx *sql.Tx) error {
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
	msg := a.plannerText()
	if msg == "" {
		msg = "未取得讨论回复，材料已保留。" + a.Notice
	}
	_, e := tx.Exec("INSERT OR IGNORE INTO bot_messages(id,conversation,kind,body) VALUES(?,?,'discussion',?)", a.ID, a.Discussion, msg)
	return e
}

func (s *Service) delegateRead(c PlanIntent) (string, error) {
	c.BatchID = ""
	c.Revision = 0
	requested := c.Program
	if external(requested) {
		c.Program = ""
	}
	b, _, e := s.preparePlan(c)
	if e != nil {
		return "", e
	}
	if len(b.Sources) != 1 {
		return "", errors.New("请明确一项只读排查")
	}
	id := uid()
	worker, path := b.executor(Task{})
	t := Task{ID: id, Title: c.Text, Agent: worker, Program: path, State: "ready", Mode: "read", Checks: []string{"给出分析依据与验证建议"}, Reason: "用户明确委派的单项只读排查", Sources: []int{1}, Branch: "fix/argus-" + strings.ToLower(id[:12])}
	if external(requested) {
		t.Agent, t.Program, t.State = requested, "", "unavailable"
		workers, _ := s.WorkerPrograms()
		for _, i := range workers {
			if i.Agent == requested && i.Usable() {
				t.Program, t.State = i.Path, "ready"
				break
			}
		}
		b.Worker, b.Program = t.Agent, t.Program
	}
	b.Tasks = []Task{t}
	b.State = "running"
	b.Authorization = digest(encode([]any{b.BotID, b.ProjectID, b.ID, t, b.Version, "read"}))
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed || s.broken {
		return "", unavailable
	}
	if e = s.saveBatch(&b); e != nil {
		return "", e
	}
	if t.State == "unavailable" {
		s.watchWorker(b.ID, t.ID, t.Agent)
	}
	s.wake()
	return b.ID, nil
}
