package live

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"strings"
)

// Bot-specific facts share the append-only message sequence. ResultRecorded
// is consumed separately. Neither projection can dispatch commands.
func (b Batch) journal(tx *sql.Tx) error {
	if b.ConversationID == "" {
		return nil
	}
	var previous Batch
	if b.Revision > 1 {
		var data []byte
		if e := tx.QueryRow("SELECT data FROM bot_revisions WHERE batch=? AND revision=?", b.ID, b.Revision-1).Scan(&data); e != nil {
			return e
		}
		if e := json.Unmarshal(data, &previous); e != nil {
			return e
		}
	}
	// Only a new request, dispatch or receipt changes the activity clock.
	// Ordinary batch saves and polling leave the current ordering intact.
	if b.State == "running" && previous.State != b.State || boardDecisionChanged(previous, b) {
		if _, err := tx.Exec("UPDATE bot_conversations SET active=max(active,cast(unixepoch('subsec')*1000 AS integer)) WHERE id=?", b.ConversationID); err != nil {
			return err
		}
	}
	event := func(kind, key, body string) error {
		_, e := tx.Exec("INSERT OR IGNORE INTO bot_messages(id,conversation,kind,body,ref) VALUES(?,?,?,?,?)", digest(encode([]string{b.ID, kind, key})), b.ConversationID, kind, body, b.ID)
		return e
	}
	if previous.State != b.State {
		text := map[string]string{"planning": "唤醒主控，核对材料", "review": "分工建议已返回，主控待机", "approved": "已确认本版范围", "running": "已交给独立执行队列", "paused": "暂停新派发", "done": "本次执行已收齐，主控待机", "cancelled": "已取消未派发请求", "incomplete": "计划待补充"}[b.State]
		if text != "" {
			if e := event("activity", fmt.Sprint(b.Revision), text); e != nil {
				return e
			}
		}
	}
	var lines, facts []string
	held, pending, deferred := 0, 0, 0
	for _, t := range b.Tasks {
		if t.Rule != nil && t.Rule.State == "delivered" {
			if e := event("activity", "rule-"+t.Rule.ID, "已答复「"+t.Title+"」，唤醒调度后待机"); e != nil {
				return e
			}
		}
		if t.SessionID != "" && t.Attempt != "" {
			if e := event("activity", "bound-"+t.Attempt, "委派给 "+t.Agent+" · "+t.Title); e != nil {
				return e
			}
		}
		if t.State == "deferred" || t.State == "cancelled" {
			held++
			if t.State == "deferred" {
				deferred++
			}
			continue
		}
		if b.State != "done" || t.ResultID == "" || t.Attempt == "" {
			continue
		}
		var numbers []string
		for _, n := range t.Sources {
			numbers = append(numbers, issueNumber.FindAllString(b.Sources[n-1], -1)...)
		}
		summary := taskBrief(t.Summary)
		state := map[string]string{reviewState: "分析待核对", "verified": "测试通过", "analyzed": "已分析", "scoped": "相关测试通过，待集成"}[t.State]
		if state == "" {
			continue
		}
		if t.State == reviewState {
			pending++
		}
		facts = append(facts, t.ID, t.ExecutionID, t.receiptKey())
		lines = append(lines, fmt.Sprintf("• %s %s · %s · %s\n%s", t.Title, strings.Join(numbers, "、"), t.Agent, state, summary))
	}
	if len(lines) > 0 && len(lines)+held == len(b.Tasks) {
		title := fmt.Sprintf("已核对 %d 项执行回执", len(lines))
		if held > 0 {
			title += fmt.Sprintf("，另有 %d 项未执行", held)
		}
		if deferred > 0 {
			title += fmt.Sprintf("（用户暂缓 %d 项，本轮未分析）", deferred)
		}
		if pending > 0 {
			title += fmt.Sprintf("，其中 %d 项分析待核对", pending)
		}
		key := b.conditionKey(selectedTasks(b, nil), "results", facts)
		_, e := tx.Exec("INSERT OR IGNORE INTO bot_messages(id,conversation,kind,body,ref) VALUES(?,?,'summary',?,?)", key, b.ConversationID, title+"。\n"+strings.Join(lines, "\n"), b.ID)
		return e
	}
	return nil
}

func (s *Service) projectReceipts() error {
	for {
		n := 0
		err := consumeReceipts(s.db, "bot-v5-activity", 256, func(tx *sql.Tx, r Receipt) error {
			n++
			if r.Kind != "ResultRecorded" {
				return nil
			}
			_, e := tx.Exec(`INSERT OR IGNORE INTO bot_messages(id,conversation,kind,body,ref)
     SELECT ?,l.conversation,'activity',CASE WHEN json_extract(t.value,'$.Stage')='未发送'
 THEN json_extract(t.value,'$.Title')||' · '||json_extract(t.value,'$.Summary')
 ELSE '执行回执 · '||json_extract(t.value,'$.Title')||' · '||substr(?,1,10) END,l.batch
     FROM executions e JOIN live_sessions s ON e.session_id=s.id
     JOIN bot_links l ON l.batch=json_extract(s.data,'$.BatchID')
     JOIN bot_batches b ON b.id=l.batch,json_each(b.data,'$.Tasks') t
     WHERE e.execution_id=? AND e.task_id=json_extract(t.value,'$.ID')
     AND e.session_id=json_extract(t.value,'$.SessionID')
     AND e.execution_id=json_extract(t.value,'$.ExecutionID')
     AND json_extract(t.value,'$.ResultID')=? AND json_extract(t.value,'$.Attempt')!=''`, r.EventID, r.AggregateID, r.ExecutionID, r.AggregateID)
			return e
		})
		if err != nil || n < 256 {
			return err
		}
	}
}
